import bcrypt from "bcryptjs";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ForbiddenError, TooManyRequestsError, ValidationError } from "../errors";
import { msg } from "../messages";
import { limiters } from "../rate-limit";
import type { RequestMeta } from "../request-context";
import { getSetting } from "../settings";
import { logActivity } from "../services/activity-log";

/**
 * Step-up confirmation (Phase 7 §3.4): risky actions need the password
 * confirmed in this session within the last N minutes (Settings › Security+).
 * Otherwise the API answers 403 { code: "STEP_UP_REQUIRED" }; the UI asks,
 * confirms and retries.
 */

/** Every action that needs a fresh confirmation. Services call requireStepUp() with one of these. */
export const STEP_UP_ACTIONS = [
  "roles.change", // create, edit permissions, delete a role
  "users.create",
  "users.delete",
  "users.grantAdmin", // give the Admin or Super Admin role
  "settings.sensitive", // Security, Security+, Data retention, Email settings
  "export", // responses, results, analysis, activity log, access report
  "responses.delete",
  "privacy.erase",
  "responses.bulkReject", // rejecting more than 20 at once
  "devices.block",
  "security.emergency",
  "sessions.revokeOther", // ending another user's sessions
] as const;
export type StepUpAction = (typeof STEP_UP_ACTIONS)[number];

export const BULK_REJECT_STEP_UP = 20;

export class StepUpRequiredError extends ForbiddenError {
  constructor(action: StepUpAction) {
    super(msg("api.stepUpRequired"), { code: "STEP_UP_REQUIRED", action });
  }
}

export async function stepUpFresh(user: Pick<CurrentUser, "stepUpAt">, now = Date.now()) {
  if (!user.stepUpAt) return false;
  const minutes = await getSetting("security.stepUpMinutes");
  return now - user.stepUpAt.getTime() <= minutes * 60_000;
}

/** Throws STEP_UP_REQUIRED unless the action was confirmed in this session recently. */
export async function requireStepUp(user: CurrentUser, action: StepUpAction) {
  // Re-read the session row: a confirmation earlier in this same request counts.
  const row = user.sessionId
    ? await db.userSession.findUnique({ where: { id: user.sessionId }, select: { stepUpAt: true, revokedAt: true } })
    : null;
  if (!row || row.revokedAt) throw new StepUpRequiredError(action);
  if (!(await stepUpFresh({ stepUpAt: row.stepUpAt }))) throw new StepUpRequiredError(action);
}

/** POST /api/auth/step-up: checks the password and stamps the session. */
export async function confirmStepUp(user: CurrentUser, input: { password?: string | null }, meta?: RequestMeta) {
  if (!user.sessionId) throw new ForbiddenError(msg("api.unauthorized"));
  const { success } = await limiters.passwordReset.limit(`stepup:${user.id}`);
  if (!success) throw new TooManyRequestsError(msg("api.tooManyRequests"));
  const u = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!input.password || !(await bcrypt.compare(input.password, u.passwordHash))) {
    await db.securityEvent.create({ data: { kind: "step_up_failed", userId: user.id, ipAddress: meta?.ip ?? null } }).catch(() => undefined);
    throw new ValidationError({ password: [msg(input.password ? "api.currentPasswordWrong" : "validation.required")] });
  }
  const now = new Date();
  await db.userSession.update({ where: { id: user.sessionId }, data: { stepUpAt: now } });
  await logActivity(
    { action: "step_up", module: "auth", subject: { type: "User", id: user.id, label: user.name }, description: msg("activity.auth.step_up") },
    { actor: user, meta },
  );
  return { confirmedAt: now, validMinutes: await getSetting("security.stepUpMinutes") };
}
