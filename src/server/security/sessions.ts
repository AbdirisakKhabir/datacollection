import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { msg } from "../messages";
import type { RequestMeta } from "../request-context";
import { getSettings } from "../settings";

/**
 * Database-backed sessions (Phase 7 §3.1). The JWT holds only the session
 * id; each request checks the row (revoked, expired, idle) and the user's
 * sessionVersion. lastSeenAt is written at most once a minute.
 */

export const TOUCH_EVERY_MS = 60_000;
export const KNOWN_DEVICE_COOKIE = "dct_known_device";

export type RevokedBy = "user" | `admin:${string}` | "emergency" | "limit" | "password" | "signout" | "deactivated";

export const deviceHash = (cookie: string) => createHash("sha256").update(`dct-device:${cookie}`).digest("hex");
export const newDeviceCookie = () => randomBytes(24).toString("base64url");

async function sessionRules() {
  const s = await getSettings(["security.sessionHours", "security.absoluteSessionHours", "security.maxSessions"]);
  return { idleHours: s["security.sessionHours"], absoluteHours: s["security.absoluteSessionHours"], maxSessions: s["security.maxSessions"] };
}

/** A new session for a successful login; the oldest ones end beyond the limit. */
export async function createSession(userId: string, meta: RequestMeta, device: string | null = null, now = new Date()) {
  const rules = await sessionRules();
  return db.$transaction(async (tx) => {
    const session = await tx.userSession.create({
      data: {
        userId,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        deviceHash: device,
        createdAt: now,
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + rules.absoluteHours * 3_600_000),
      },
    });
    const active = await tx.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    const extra = active.filter((s) => s.id !== session.id).slice(Math.max(0, rules.maxSessions - 1));
    if (extra.length) {
      await tx.userSession.updateMany({ where: { id: { in: extra.map((s) => s.id) } }, data: { revokedAt: now, revokedBy: "limit" } });
    }
    return session;
  });
}

export interface LiveSession {
  id: string;
  userId: string;
  stepUpAt: Date | null;
  createdAt: Date;
}

/** The session row if it may still be used, else null. Touches lastSeenAt (and the user's lastActivityAt). */
export async function validateSession(sessionId: string, userId: string, now = new Date()): Promise<LiveSession | null> {
  if (!sessionId) return null;
  const s = await db.userSession.findUnique({ where: { id: sessionId } });
  if (!s || s.userId !== userId || s.revokedAt || s.expiresAt <= now) return null;
  const { idleHours } = await sessionRules();
  if (now.getTime() - s.lastSeenAt.getTime() > idleHours * 3_600_000) return null;
  if (now.getTime() - s.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await db.userSession.update({ where: { id: s.id }, data: { lastSeenAt: now } });
    await db.user.update({ where: { id: userId }, data: { lastActivityAt: now } });
  }
  return { id: s.id, userId: s.userId, stepUpAt: s.stepUpAt, createdAt: s.createdAt };
}

export async function revokeSession(id: string, by: RevokedBy) {
  await db.userSession.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokedBy: by } });
}

/** Ends every session of a user (except one, e.g. the current). Returns how many ended. */
export async function revokeUserSessions(userId: string, by: RevokedBy, exceptId?: string | null, tx: Prisma.TransactionClient = db) {
  const r = await tx.userSession.updateMany({
    where: { userId, revokedAt: null, ...(exceptId ? { id: { not: exceptId } } : {}) },
    data: { revokedAt: new Date(), revokedBy: by },
  });
  return r.count;
}

/* ------------------------------ lists ------------------------------ */

const sessionSelect = {
  id: true,
  userId: true,
  ipAddress: true,
  userAgent: true,
  createdAt: true,
  lastSeenAt: true,
  expiresAt: true,
  user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
} satisfies Prisma.UserSessionSelect;

type Row = Prisma.UserSessionGetPayload<{ select: typeof sessionSelect }>;

/** "Chrome on Windows" from a user agent (no library needed for the common cases). */
export function describeAgent(ua: string | null | undefined): { browser: string; os: string; label: string } {
  const s = ua ?? "";
  const browser = /Edg\//.test(s) ? "Edge" : /OPR\/|Opera/.test(s) ? "Opera" : /SamsungBrowser/.test(s) ? "Samsung Internet" : /Firefox\//.test(s) ? "Firefox" : /Chrome\//.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : s ? msg("security.agent.otherBrowser") : msg("security.agent.unknown");
  const os = /Windows/.test(s) ? "Windows" : /Android/.test(s) ? "Android" : /iPhone|iPad|iOS/.test(s) ? "iOS" : /Mac OS X|Macintosh/.test(s) ? "macOS" : /Linux/.test(s) ? "Linux" : "";
  return { browser, os, label: os ? msg("security.agent.on", { browser, os }) : browser };
}

function view(r: Row, currentId?: string | null) {
  const agent = describeAgent(r.userAgent);
  return {
    id: r.id,
    user: { id: r.user.id, name: r.user.name, email: r.user.email, role: r.user.role.name },
    device: agent.label,
    browser: agent.browser,
    os: agent.os,
    ipAddress: r.ipAddress,
    createdAt: r.createdAt,
    lastSeenAt: r.lastSeenAt,
    expiresAt: r.expiresAt,
    current: r.id === currentId,
  };
}
export type SessionView = ReturnType<typeof view>;

export async function activeSessionWhere(now = new Date()): Promise<Prisma.UserSessionWhereInput> {
  const { idleHours } = await sessionRules();
  return { revokedAt: null, expiresAt: { gt: now }, lastSeenAt: { gt: new Date(now.getTime() - idleHours * 3_600_000) } };
}

export async function listUserSessions(userId: string, currentId?: string | null) {
  const rows = await db.userSession.findMany({ where: { userId, ...(await activeSessionWhere()) }, select: sessionSelect, orderBy: { lastSeenAt: "desc" } });
  return rows.map((r) => view(r, currentId));
}

export async function listAllSessions(q: { userId?: string; roleId?: string; page: number; perPage: number }, currentId?: string | null) {
  const where: Prisma.UserSessionWhereInput = {
    ...(await activeSessionWhere()),
    ...(q.userId ? { userId: q.userId } : {}),
    ...(q.roleId ? { user: { roleId: q.roleId } } : {}),
  };
  const [total, rows] = await Promise.all([
    db.userSession.count({ where }),
    db.userSession.findMany({ where, select: sessionSelect, orderBy: { lastSeenAt: "desc" }, skip: (q.page - 1) * q.perPage, take: q.perPage }),
  ]);
  return { data: rows.map((r) => view(r, currentId)), meta: { page: q.page, perPage: q.perPage, total, lastPage: Math.max(1, Math.ceil(total / q.perPage)) } };
}
