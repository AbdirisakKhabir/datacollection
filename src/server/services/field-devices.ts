import { createHash, randomBytes } from "node:crypto";
import { requireStepUp } from "../security/step-up";
import type { NextRequest } from "next/server";
import type { DeviceStatus, FieldDevice } from "@/generated/prisma/client";
import { can, loadCurrentUser, type CurrentUser } from "../authorize";
import { db } from "../db";
import { getSettings } from "../settings";
import { ConflictError, HttpError, NotFoundError } from "../errors";
import { msg } from "../messages";
import { limiters } from "../rate-limit";
import { logActivity } from "./activity-log";

/**
 * Field app devices and their tokens (spec §8). A token is 32 random bytes,
 * shown to the phone once and stored only as SHA-256. It lasts 30 days and
 * is renewed on every sync; the previous one keeps working for 5 minutes.
 */
export const TOKEN_DAYS = 30;
export const PREVIOUS_TOKEN_GRACE_MS = 5 * 60_000;
export const MAX_ACTIVE_DEVICES = 2;

/** Settings › Field app (the constants above are the defaults). */
async function deviceRules() {
  const s = await getSettings(["field.maxDevices", "field.tokenDays"]);
  return { maxDevices: s["field.maxDevices"], tokenDays: s["field.tokenDays"] };
}

export type DeviceAction = "SIGN_OUT" | "WIPE" | "LOGIN_REQUIRED" | null;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/** Error the phone understands: `code` tells it what to do. */
export class FieldAuthError extends HttpError {
  constructor(status: number, message: string, code: "LOGIN_REQUIRED" | "WIPE" | "NO_TOKEN") {
    super(status, message, undefined, { code, action: code === "NO_TOKEN" ? "LOGIN_REQUIRED" : code });
  }
}

export async function registerDevice(user: CurrentUser, input: { name: string; appVersion?: string | null; userAgent?: string | null; replaceDeviceId?: string | null }, sessionVersion: number) {
  if (!can(user, "responses.create")) throw new HttpError(403, msg("api.fieldNotAgent"));
  if (input.replaceDeviceId) {
    // Same phone, new login (e.g. after a password reset): the old registration ends.
    await db.fieldDevice.updateMany({ where: { id: input.replaceDeviceId, userId: user.id, status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } }, data: { status: "SIGNED_OUT" } });
  }
  const active = await db.fieldDevice.count({ where: { userId: user.id, status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } } });
  const { maxDevices, tokenDays } = await deviceRules();
  if (active >= maxDevices) throw new ConflictError(msg("api.fieldTooManyDevices", { max: maxDevices }));
  const token = newToken();
  // Phase 7 §5.3: the server half of the phone's encryption key.
  const { newServerWrapKey } = await import("../security/field-keys");
  const wrap = newServerWrapKey();
  const device = await db.$transaction(async (tx) => {
    const d = await tx.fieldDevice.create({
      data: {
        serverWrapKey: wrap.stored,
        userId: user.id,
        name: input.name.slice(0, 120),
        appVersion: input.appVersion?.slice(0, 20) ?? null,
        userAgent: input.userAgent?.slice(0, 255) ?? null,
        tokenHash: hashToken(token),
        tokenExpiresAt: new Date(Date.now() + tokenDays * 86_400_000),
        sessionVersion,
      },
    });
    await logActivity(
      {
        action: "device_registered",
        module: "field_assignments",
        subject: { type: "FieldDevice", id: d.id, label: d.name },
        description: msg("activity.field_assignments.device_registered", { device: d.name, agent: user.name }),
      },
      { tx, actor: user },
    );
    return d;
  });
  return { device, token, wrapKey: wrap.raw };
}

/** A new token for the phone; the old one works for 5 more minutes. */
export async function renewToken(device: FieldDevice) {
  const token = newToken();
  await db.fieldDevice.update({
    where: { id: device.id },
    data: {
      tokenHash: hashToken(token),
      prevTokenHash: device.tokenHash,
      prevTokenUntil: new Date(Date.now() + PREVIOUS_TOKEN_GRACE_MS),
      tokenExpiresAt: new Date(Date.now() + (await deviceRules()).tokenDays * 86_400_000),
    },
  });
  return token;
}

export function actionFor(status: DeviceStatus): DeviceAction {
  return status === "SIGN_OUT_PENDING" ? "SIGN_OUT" : status === "BLOCKED" ? "WIPE" : null;
}

export interface FieldContext {
  device: FieldDevice;
  user: CurrentUser;
  action: DeviceAction;
}

/**
 * Checks `Authorization: Bearer <device token>`, the device status and the
 * user (active, same sessionVersion). Never deletes anything: a phone with a
 * login problem keeps its waiting interviews.
 */
export async function authenticateDevice(req: NextRequest, now = new Date()): Promise<FieldContext> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new FieldAuthError(401, msg("api.fieldLoginAgain"), "NO_TOKEN");
  const hash = hashToken(token);
  const device =
    (await db.fieldDevice.findUnique({ where: { tokenHash: hash } })) ??
    (await db.fieldDevice.findFirst({ where: { prevTokenHash: hash, prevTokenUntil: { gt: now } } }));
  if (!device) throw new FieldAuthError(401, msg("api.fieldLoginAgain"), "LOGIN_REQUIRED");
  if (device.status === "BLOCKED") {
    // FIELD_DEVICE_ABUSE: a blocked device that keeps calling.
    const { recordEvent } = await import("../security/monitor");
    await recordEvent("device_blocked_call", { userId: device.userId, subject: device.id, ipAddress: req.headers.get("x-real-ip") });
    throw new FieldAuthError(403, msg("api.fieldDeviceBlocked"), "WIPE");
  }
  if (device.status === "SIGNED_OUT" || device.tokenExpiresAt <= now) throw new FieldAuthError(401, msg("api.fieldLoginAgain"), "LOGIN_REQUIRED");

  const { success } = await limiters.fieldApi.limit(device.id);
  if (!success) throw new HttpError(429, msg("api.tooManyRequests"));

  const user = await loadCurrentUser(device.userId, device.sessionVersion);
  if (!user || !can(user, "responses.create")) throw new FieldAuthError(401, msg("api.fieldLoginAgain"), "LOGIN_REQUIRED");

  await db.fieldDevice.update({ where: { id: device.id }, data: { lastSeenAt: now } });
  // Unused accounts (Phase 7 §4.2): field agents count from their last sync, not only dashboard logins.
  await db.user.updateMany({ where: { id: device.userId, OR: [{ lastActivityAt: null }, { lastActivityAt: { lt: new Date(now.getTime() - 3_600_000) } }] }, data: { lastActivityAt: now } });
  return { device, user, action: actionFor(device.status) };
}

/* ------------------------------ dashboard ------------------------------ */

export function deviceScopeWhere(user: CurrentUser) {
  if (user.regionScope === "ALL") return {};
  // Agents who work in the supervisor's regions (assignments there), or whose own regions overlap.
  return {
    user: {
      OR: [
        { assignmentsAsAgent: { some: { regionId: { in: user.regionIds } } } },
        { regions: { some: { regionId: { in: user.regionIds } } } },
      ],
    },
  };
}

export async function listDevices(user: CurrentUser) {
  return db.fieldDevice.findMany({
    where: deviceScopeWhere(user),
    select: {
      id: true,
      name: true,
      appVersion: true,
      status: true,
      waitingCount: true,
      storageUsedMb: true,
      clockOffsetSec: true,
      firstSeenAt: true,
      lastSeenAt: true,
      lastSyncAt: true,
      user: { select: { id: true, name: true } },
    },
    orderBy: { lastSeenAt: "desc" },
  });
}

const NEXT: Record<"sign-out" | "block" | "unblock", { from: DeviceStatus[]; to: DeviceStatus; action: string }> = {
  "sign-out": { from: ["ACTIVE"], to: "SIGN_OUT_PENDING", action: "device_signed_out" },
  block: { from: ["ACTIVE", "SIGN_OUT_PENDING", "SIGNED_OUT"], to: "BLOCKED", action: "device_blocked" },
  // Unblocking needs a fresh login, so the device ends up signed out.
  unblock: { from: ["BLOCKED", "SIGNED_OUT", "SIGN_OUT_PENDING"], to: "SIGNED_OUT", action: "device_unblocked" },
};

export async function deviceAction(user: CurrentUser, id: string, kind: keyof typeof NEXT, reason?: string | null) {
  const d = await db.fieldDevice.findFirst({ where: { id, ...deviceScopeWhere(user) }, include: { user: { select: { name: true } } } });
  if (!d) throw new NotFoundError(msg("api.fieldDeviceNotFound"));
  const rule = NEXT[kind];
  if (!rule.from.includes(d.status)) throw new ConflictError(msg("api.fieldDeviceState"));
  if (kind === "block") await requireStepUp(user, "devices.block");
  return db.$transaction(async (tx) => {
    // Blocking deletes the server device key, so the phone's data can't be opened with a new login (Phase 7 §5.3).
    const updated = await tx.fieldDevice.update({ where: { id }, data: { status: rule.to, ...(rule.to === "BLOCKED" ? { serverWrapKey: null } : {}) } });
    await logActivity(
      {
        action: rule.action,
        module: "field_assignments",
        subject: { type: "FieldDevice", id, label: d.name },
        description: msg(`activity.field_assignments.${rule.action}`, { device: d.name, agent: d.user.name, reason: reason ? ` (${reason})` : "" }),
        changes: { status: { old: d.status, new: rule.to } },
      },
      { tx, actor: user },
    );
    return updated;
  });
}
