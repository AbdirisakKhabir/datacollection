import bcrypt from "bcryptjs";
import { checkPassword, MAX_PASSWORD_LENGTH, type PasswordProblem } from "@/shared/password-strength";
import { db, type Tx } from "../db";
import { ValidationError } from "../errors";
import { msg } from "../messages";
import { getSettings } from "../settings";
import { logActivity, type Actor } from "../services/activity-log";
import { SUPER_ADMIN_ROLE } from "../default-roles";

/**
 * Password rules (Phase 7 §3.2): minimum length by role, strength score,
 * common passwords, the user's own name/email/"telesom", and no reuse of
 * the last N passwords. No forced expiry.
 */

export const ADMIN_ROLES = [SUPER_ADMIN_ROLE, "Admin"];

export async function passwordRules(roleName: string | null | undefined) {
  const s = await getSettings(["security.minPasswordLength", "security.minPasswordLengthAdmin", "security.minPasswordScore", "security.passwordHistory"]);
  const admin = roleName ? ADMIN_ROLES.includes(roleName) : false;
  return {
    minLength: admin ? Math.max(s["security.minPasswordLength"], s["security.minPasswordLengthAdmin"]) : s["security.minPasswordLength"],
    maxLength: MAX_PASSWORD_LENGTH,
    minScore: s["security.minPasswordScore"],
    history: s["security.passwordHistory"],
  };
}

export function problemMessage(problem: PasswordProblem, minLength: number) {
  if (problem === "tooShort") return msg("validation.passwordLengthMin", { min: minLength });
  if (problem === "tooLong") return msg("validation.passwordLengthMax", { max: MAX_PASSWORD_LENGTH });
  return msg(`validation.password_${problem}`);
}

interface Target {
  id?: string | null;
  name: string;
  email: string;
  roleName?: string | null;
}

/**
 * Throws a 422 with the reason ("Too common", "Contains your name") and logs
 * `password_rejected_weak` when the password breaks a rule.
 */
export async function assertStrongPassword(password: string, user: Target, field = "password", actor?: Actor | null) {
  const rules = await passwordRules(user.roleName);
  const result = checkPassword(password, { ...rules, name: user.name, email: user.email });
  if (!result.ok) {
    const problem = result.problems[0];
    if (user.id && problem !== "tooShort" && problem !== "tooLong") {
      await logActivity(
        { action: "password_rejected_weak", module: "auth", subject: { type: "User", id: user.id, label: user.name }, description: msg("activity.auth.password_rejected_weak", { reason: msg(`security.passwordProblems.${problem}`) }) },
        { actor: actor ?? { id: user.id, name: user.name } },
      );
    }
    const text = problemMessage(problem, rules.minLength);
    throw new ValidationError({ [field]: [text] }, text);
  }
  if (user.id && rules.history > 0 && (await wasUsedBefore(user.id, password, rules.history))) {
    const text = msg("validation.password_reused", { count: rules.history });
    throw new ValidationError({ [field]: [text] }, text);
  }
  return result;
}

/** True when the password matches the current one or one of the last `count` (bcrypt hashes only). */
export async function wasUsedBefore(userId: string, password: string, count: number) {
  const [user, old] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }),
    db.passwordHistory.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: count, select: { passwordHash: true } }),
  ]);
  for (const hash of [user?.passwordHash, ...old.map((o) => o.passwordHash)]) {
    if (hash && (await bcrypt.compare(password, hash))) return true;
  }
  return false;
}

/** Keeps the old hash when a password changes; only the last N stay. */
export async function rememberOldPassword(tx: Tx, userId: string, oldHash: string) {
  const { "security.passwordHistory": keep } = await getSettings(["security.passwordHistory"]);
  if (keep <= 0) return;
  await tx.passwordHistory.create({ data: { userId, passwordHash: oldHash } });
  const stale = await tx.passwordHistory.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, skip: keep, select: { id: true } });
  if (stale.length) await tx.passwordHistory.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
}

/** At login (before the plain password is gone): does the current password still meet the rules? */
export async function meetsCurrentRules(password: string, user: Target) {
  const rules = await passwordRules(user.roleName);
  return checkPassword(password, { ...rules, name: user.name, email: user.email }).ok;
}
