import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ForbiddenError, HttpError, ValidationError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "../services/activity-log";

/**
 * Emergency controls (Phase 7 §10.1). Switches stay on until turned off;
 * actions run once. Every change needs a reason, is logged, and raises a
 * High alert. Read through a short in-process cache (cleared on change).
 */
export const EMERGENCY_SWITCHES = ["read_only", "pause_public", "stop_field_sync", "disable_exports"] as const;
export type EmergencySwitchKey = (typeof EMERGENCY_SWITCHES)[number];
export const EMERGENCY_ACTIONS = ["sign_out_all", "force_password_change", "block_all_devices"] as const;
export type EmergencyAction = (typeof EMERGENCY_ACTIONS)[number];

const CACHE_MS = 10_000;
const g = globalThis as unknown as { emergencyCache?: { at: number; on: Set<EmergencySwitchKey> } };

export function clearEmergencyCache() {
  g.emergencyCache = undefined;
}

export async function switchesOn(): Promise<Set<EmergencySwitchKey>> {
  if (g.emergencyCache && Date.now() - g.emergencyCache.at < CACHE_MS) return g.emergencyCache.on;
  let on = new Set<EmergencySwitchKey>();
  try {
    const rows = await db.emergencySwitch.findMany({ where: { isOn: true }, select: { key: true } });
    on = new Set(rows.map((r) => r.key as EmergencySwitchKey));
  } catch {
    /* table missing (old database): nothing is on */
  }
  g.emergencyCache = { at: Date.now(), on };
  return on;
}

export async function isOn(key: EmergencySwitchKey) {
  return (await switchesOn()).has(key);
}

/** 423 for changes while read-only mode is on (Super Admins are let through). */
export class ReadOnlyError extends HttpError {
  constructor() {
    super(423, msg("api.readOnlyMode"), undefined, { code: "READ_ONLY" });
  }
}

export async function assertWritable(user: Pick<CurrentUser, "role"> | null) {
  if (user?.role.isLocked) return;
  if (await isOn("read_only")) throw new ReadOnlyError();
}

export async function assertExportsAllowed() {
  if (await isOn("disable_exports")) throw new ForbiddenError(msg("api.exportsDisabled"), { code: "EXPORTS_DISABLED" });
}

export async function emergencyState() {
  const rows = await db.emergencySwitch.findMany();
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const names = new Map<string, string>();
  const ids = rows.map((r) => r.changedById).filter(Boolean) as string[];
  if (ids.length) for (const u of await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })) names.set(u.id, u.name);
  return EMERGENCY_SWITCHES.map((key) => {
    const r = byKey.get(key);
    return { key, isOn: Boolean(r?.isOn), reason: r?.reason ?? null, changedAt: r?.changedAt ?? null, changedBy: r?.changedById ? (names.get(r.changedById) ?? null) : null };
  });
}

/** Turns a switch on or off (step-up checked by the caller's service). */
export async function setSwitch(actor: CurrentUser, key: EmergencySwitchKey, on: boolean, reason: string) {
  if (!reason.trim()) throw new ValidationError({ reason: [msg("validation.required")] });
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.emergencySwitch.upsert({
      where: { key },
      update: { isOn: on, reason: reason.slice(0, 255), changedById: actor.id, changedAt: now },
      create: { key, isOn: on, reason: reason.slice(0, 255), changedById: actor.id, changedAt: now },
    });
    await logActivity(
      {
        action: "emergency_switch",
        module: "security",
        subject: null,
        description: msg(on ? "activity.security.emergency_on" : "activity.security.emergency_off", { name: msg(`security.emergency.switches.${key}.title`), reason: reason.slice(0, 120) }),
        changes: { [key]: { old: !on, new: on }, reason: { old: null, new: reason.slice(0, 200) } },
      },
      { tx, actor },
    );
  });
  clearEmergencyCache();
  const { raiseAlert } = await import("./alerts");
  await raiseAlert({ code: "EMERGENCY_SWITCH", severity: "HIGH", title: msg(on ? "security.alerts.emergencyOn" : "security.alerts.emergencyOff", { name: msg(`security.emergency.switches.${key}.title`), by: actor.name }), details: { key, on, reason }, userId: actor.id, dedupeKey: null });
}

/** One-shot actions: sign everyone out, force password changes, block every field device. */
export async function runAction(actor: CurrentUser, action: EmergencyAction, reason: string) {
  if (!reason.trim()) throw new ValidationError({ reason: [msg("validation.required")] });
  if (!actor.role.isLocked && action !== "block_all_devices") throw new ForbiddenError(msg("api.onlySuperAdmin"));
  const now = new Date();
  let affected = 0;
  await db.$transaction(async (tx) => {
    if (action === "sign_out_all") {
      affected = (await tx.userSession.updateMany({ where: { revokedAt: null, ...(actor.sessionId ? { id: { not: actor.sessionId } } : {}) }, data: { revokedAt: now, revokedBy: "emergency" } })).count;
    } else if (action === "force_password_change") {
      affected = (await tx.user.updateMany({ where: { deletedAt: null, id: { not: actor.id } }, data: { mustChangePassword: true } })).count;
    } else {
      affected = (await tx.fieldDevice.updateMany({ where: { status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } }, data: { status: "BLOCKED", serverWrapKey: null } })).count;
    }
    await logActivity(
      {
        action: "emergency_action",
        module: "security",
        subject: null,
        description: msg("activity.security.emergency_action", { name: msg(`security.emergency.actions.${action}.title`), count: affected, reason: reason.slice(0, 120) }),
        changes: { action: { old: null, new: action }, affected: { old: null, new: affected }, reason: { old: null, new: reason.slice(0, 200) } },
      },
      { tx, actor },
    );
  });
  const { raiseAlert } = await import("./alerts");
  await raiseAlert({ code: "EMERGENCY_SWITCH", severity: "HIGH", title: msg("security.alerts.emergencyAction", { name: msg(`security.emergency.actions.${action}.title`), by: actor.name }), details: { action, affected, reason }, userId: actor.id, dedupeKey: null });
  return { affected };
}
