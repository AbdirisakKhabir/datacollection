import { requireUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { revokeUserSessions } from "@/server/security/sessions";
import { logActivity } from "@/server/services/activity-log";

/** "Sign out all other sessions". */
export const POST = route(async () => {
  const user = await requireUser({ allowPasswordChange: true });
  const count = await revokeUserSessions(user.id, "user", user.sessionId);
  if (count) await logActivity({ action: "session_revoked", module: "auth", subject: { type: "User", id: user.id, label: user.name }, description: msg("activity.auth.sessions_revoked_others", { count }) }, { actor: user });
  return json({ data: { count } });
});
