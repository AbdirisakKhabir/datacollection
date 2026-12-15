import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { db } from "@/server/db";
import { resetLimiters } from "@/server/rate-limit";
import { session } from "./setup/env";

let counter = 0;
const PASSWORD_HASH = bcrypt.hashSync("Quiet-Harbor-Lamp-47", 4);
export const TEST_PASSWORD = "Quiet-Harbor-Lamp-47";

export async function roleId(name: string) {
  return (await db.role.findUniqueOrThrow({ where: { name } })).id;
}

export async function makeUser(
  roleName: string,
  overrides: Partial<{
    name: string;
    email: string;
    status: "ACTIVE" | "INACTIVE" | "LOCKED";
    mustChangePassword: boolean;
    lockedUntil: Date | null;
    failedLoginAttempts: number;
  }> = {},
) {
  counter++;
  const stamp = `${Date.now().toString(36)}${counter}`;
  return db.user.create({
    data: {
      name: overrides.name ?? `${roleName} ${stamp}`,
      email: overrides.email ?? `user-${stamp}@test.local`,
      passwordHash: PASSWORD_HASH,
      roleId: await roleId(roleName),
      status: overrides.status ?? "ACTIVE",
      mustChangePassword: overrides.mustChangePassword ?? false,
      lockedUntil: overrides.lockedUntil ?? null,
      failedLoginAttempts: overrides.failedLoginAttempts ?? 0,
    },
  });
}

/** Makes the mocked auth() return this user's session. */
export async function actAs(user: { id: string } | null, options: { stepUp?: boolean } = {}) {
  if (!user) {
    session.current = null;
    return;
  }
  const fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  // A real session row (Phase 7 §3.1); `stepUp` marks the password as just confirmed.
  const row = await db.userSession.create({
    data: { userId: fresh.id, expiresAt: new Date(Date.now() + 12 * 3_600_000), stepUpAt: options.stepUp === false ? null : new Date(), userAgent: "vitest" },
  });
  session.current = { userId: fresh.id, sessionVersion: fresh.sessionVersion, sessionId: row.id };
  return row;
}

/** Keeps the current token (e.g. to prove an old session is rejected). */
export function keepSession() {
  return session.current;
}

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

export async function call(
  handler: unknown,
  options: {
    method?: string;
    url?: string;
    body?: unknown;
    params?: Record<string, string>;
    headers?: Record<string, string>;
  } = {},
) {
  const req = new NextRequest(new URL(options.url ?? "/api/test", "http://localhost"), {
    method: options.method ?? "GET",
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const res = await (handler as Handler)(req, {
    params: Promise.resolve(options.params ?? {}),
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: res.status, body: json as any, text, headers: res.headers };
}

export async function resetRateLimits() {
  resetLimiters();
  // The per-IP sign-in block counts failed logins of the last 15 minutes (Phase 7 §3.5);
  // repeated test runs from one machine would otherwise trip it.
  await db.securityEvent.deleteMany({ where: { kind: "login_failed" } });
}

export async function lastLog(where: { action?: string; module?: string; subjectId?: string } = {}) {
  return db.activityLog.findFirst({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
}

/**
 * Exports return { data: { downloadUrl } } (Phase 7 §9.2): follows the
 * one-time link as the current user and returns the file.
 */
export async function downloadOf(res: { status: number; body: { data?: { downloadUrl?: string } } }) {
  const url = res.body?.data?.downloadUrl;
  if (!url) throw new Error(`No download link (status ${res.status}): ${JSON.stringify(res.body)}`);
  const { GET } = await import("@/app/api/downloads/[id]/route");
  const id = /\/api\/downloads\/([^?]+)/.exec(url)![1];
  const file = await GET(new NextRequest(new URL(url, "http://localhost")), { params: Promise.resolve({ id }) });
  const buffer = Buffer.from(await file.arrayBuffer());
  return { status: file.status, headers: file.headers, buffer, text: buffer.toString("utf8") };
}
