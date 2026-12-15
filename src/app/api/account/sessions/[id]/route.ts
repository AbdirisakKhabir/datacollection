import { requireUser } from "@/server/authorize";
import { NotFoundError } from "@/server/errors";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { db } from "@/server/db";
import { revokeSession } from "@/server/security/sessions";
import { logActivity } from "@/server/services/activity-log";

/** Sign out one of my own sessions. */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser({ allowPasswordChange: true });
  const { id } = await params;
  const s = await db.userSession.findFirst({ where: { id, userId: user.id, revokedAt: null } });
  if (!s) throw new NotFoundError(msg("api.notFound"));
  await revokeSession(id, "user");
  await logActivity({ action: "session_revoked", module: "auth", subject: { type: "User", id: user.id, label: user.name }, description: msg("activity.auth.session_revoked_own") }, { actor: user });
  return json({ data: { id } });
});
