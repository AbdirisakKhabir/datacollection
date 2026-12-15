import bcrypt from "bcryptjs";
import { loginSchema } from "@/lib/validation/auth";
import { db } from "../db";
import { msg } from "../messages";
import { limiters } from "../rate-limit";
import type { RequestMeta } from "../request-context";
import { getSettings } from "../settings";
import { logActivity } from "./activity-log";

/** Defaults; the live values come from Settings › Security. */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

/** Lock-out rules from Settings › Security. */
export async function lockoutRules() {
  const s = await getSettings(["security.maxFailedLogins", "security.lockMinutes"]);
  return { maxFailed: s["security.maxFailedLogins"], lockMinutes: s["security.lockMinutes"] };
}

/** Per-IP limit (Phase 7 §3.5): too many failed logins from one address blocks its logins for a while. */
export async function ipBlocked(ip: string | null, now = new Date()) {
  if (!ip) return false;
  const s = await getSettings(["security.ipFailedLogins", "security.ipBlockMinutes"]);
  const since = new Date(now.getTime() - Math.max(15, s["security.ipBlockMinutes"]) * 60_000);
  const failures = await db.securityEvent.count({ where: { kind: "login_failed", ipAddress: ip, createdAt: { gte: since } } });
  // Load and e2e tests sign in from one machine (RATE_LIMIT_MULTIPLIER; ignored in production).
  const { multiplier } = await import("../rate-limit");
  return failures >= s["security.ipFailedLogins"] * multiplier();
}

export type LoginErrorCode = "invalid" | "locked" | "inactive" | "rate_limited";

export class LoginError extends Error {
  constructor(public code: LoginErrorCode) {
    super(code);
    this.name = "LoginError";
  }
}

// Compared against when the email doesn't exist, so timing doesn't leak it.
const DUMMY_HASH = "$2b$12$1Q0uVkqrZcceO12Ha4h29OFbtRVZSCP1TOHSZdz9z6UG1Rq0Z0pV6";

/**
 * Checks credentials and applies the lock-out rules (spec section 6).
 * Returns the user id and sessionVersion for the JWT, or throws LoginError.
 */
export async function verifyLogin(
  credentials: { email: string; password: string },
  meta: RequestMeta,
): Promise<{ id: string; sessionVersion: number }> {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) throw new LoginError("invalid");
  const { email, password } = parsed.data;

  const { success } = await limiters.login.limit(`${meta.ip ?? "unknown"}:${email}`);
  if (!success) throw new LoginError("rate_limited");
  if (await ipBlocked(meta.ip)) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw new LoginError("rate_limited");
  }

  const user = await db.user.findFirst({
    where: { email, deletedAt: null },
    select: {
      id: true,
      name: true,
      status: true,
      lockedUntil: true,
      failedLoginAttempts: true,
      sessionVersion: true,
      passwordHash: true,
      email: true,
      mustChangePassword: true,
      role: { select: { name: true } },
    },
  });

  const failed = async (actor: { id: string; name: string } | null) => {
    // Detectors (brute force, password spraying) read these.
    await db.securityEvent.create({ data: { kind: "login_failed", userId: actor?.id ?? null, ipAddress: meta.ip, subject: email.slice(0, 190) } }).catch(() => undefined);
    return logActivity(
      {
        action: "login_failed",
        module: "auth",
        subject: actor ? { type: "User", id: actor.id, label: actor.name } : null,
        description: msg("activity.auth.login_failed", { email }),
      },
      { actor: actor ?? { id: null, name: email }, meta },
    );
  };

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    await failed(null);
    throw new LoginError("invalid");
  }

  const actor = { id: user.id, name: user.name };

  if (user.status === "INACTIVE") {
    await failed(actor);
    throw new LoginError("inactive");
  }

  let attempts = user.failedLoginAttempts;
  if (user.status === "LOCKED") {
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await failed(actor);
      throw new LoginError("locked");
    }
    // The lock has expired: start again.
    attempts = 0;
    await db.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE", lockedUntil: null, failedLoginAttempts: 0 },
    });
  }

  /** A wrong password: count it, lock after the limit. */
  const registerFailure = async (): Promise<never> => {
    attempts += 1;
    const rules = await lockoutRules();
    if (attempts >= rules.maxFailed) {
      await db.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: attempts,
          status: "LOCKED",
          lockedUntil: new Date(Date.now() + rules.lockMinutes * 60_000),
        },
      });
      await failed(actor);
      await logActivity(
        {
          action: "account_locked",
          module: "auth",
          subject: { type: "User", id: user.id, label: user.name },
          description: msg("activity.auth.account_locked", { count: rules.maxFailed }),
        },
        { actor, meta },
      );
      throw new LoginError("locked");
    }
    await db.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: attempts },
    });
    await failed(actor);
    throw new LoginError("invalid");
  };

  if (!(await bcrypt.compare(password, user.passwordHash))) await registerFailure();

  // Phase 7 §3.2: an old password that no longer meets the rules must be changed now
  // (checked here, the only time the plain password is known).
  const { meetsCurrentRules } = await import("../security/passwords");
  const weak = !user.mustChangePassword && !(await meetsCurrentRules(password, { name: user.name, email: user.email, roleName: user.role.name }));
  await db.user.update({
    where: { id: user.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      lastLoginIp: meta.ip,
      lastActivityAt: new Date(),
      ...(weak ? { mustChangePassword: true } : {}),
    },
  });
  await logActivity(
    {
      action: "login",
      module: "auth",
      subject: { type: "User", id: user.id, label: user.name },
      description: msg("activity.auth.login"),
    },
    { actor, meta },
  );
  return { id: user.id, sessionVersion: user.sessionVersion };
}
