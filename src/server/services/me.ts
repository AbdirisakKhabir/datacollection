import bcrypt from "bcryptjs";
import type { ChangePasswordInput } from "@/lib/validation/auth";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { TooManyRequestsError, ValidationError } from "../errors";
import { msg } from "../messages";
import { limiters } from "../rate-limit";
import { logActivity } from "./activity-log";
import { assertStrongPassword, rememberOldPassword } from "../security/passwords";
import { revokeSession, revokeUserSessions } from "../security/sessions";

export async function getMe(user: CurrentUser) {
  const regions = user.regionIds.length
    ? await db.region.findMany({
        where: { id: { in: user.regionIds } },
        select: { id: true, name: true, code: true },
      })
    : [];
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      avatarUrl: user.avatarUrl,
      language: user.language,
      mustChangePassword: user.mustChangePassword,
    },
    role: user.role,
    permissions: user.permissions,
    regionScope: user.regionScope,
    regionIds: user.regionIds,
    regions,
  };
}

export async function changePassword(user: CurrentUser, input: ChangePasswordInput) {
  const { success } = await limiters.passwordReset.limit(`self:${user.id}`);
  if (!success) throw new TooManyRequestsError(msg("api.tooManyRequests"));

  const row = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true, email: true },
  });
  const role = user.role.name;
  if (!(await bcrypt.compare(input.currentPassword, row.passwordHash))) {
    throw new ValidationError({ currentPassword: [msg("api.currentPasswordWrong")] });
  }
  if (input.newPassword === input.currentPassword) {
    throw new ValidationError({ newPassword: [msg("api.passwordSameAsOld")] });
  }
  if (input.newPassword.toLowerCase() === row.email.toLowerCase()) {
    throw new ValidationError({ newPassword: [msg("validation.passwordSameAsEmail")] });
  }

  await assertStrongPassword(input.newPassword, { id: user.id, name: user.name, email: row.email, roleName: role }, "newPassword");
  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await db.$transaction(async (tx) => {
    await rememberOldPassword(tx, user.id, row.passwordHash);
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: new Date(),
        sessionVersion: { increment: 1 },
      },
    });
    await revokeUserSessions(user.id, "password", null, tx);
    await logActivity(
      {
        action: "password_changed",
        module: "auth",
        subject: { type: "User", id: user.id, label: user.name },
        description: msg("activity.auth.password_changed"),
      },
      { tx, actor: { id: user.id, name: user.name } },
    );
  });
}

export async function logLogout(user: CurrentUser) {
  if (user.sessionId) await revokeSession(user.sessionId, "signout");
  await logActivity(
    {
      action: "logout",
      module: "auth",
      subject: { type: "User", id: user.id, label: user.name },
      description: msg("activity.auth.logout"),
    },
    { actor: { id: user.id, name: user.name } },
  );
}
