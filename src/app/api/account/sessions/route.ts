import { requireUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listUserSessions } from "@/server/security/sessions";

/** My sessions (Phase 7 §3.1). */
export const GET = route(async () => {
  const user = await requireUser({ allowPasswordChange: true });
  return json({ data: await listUserSessions(user.id, user.sessionId) }, { headers: { "Cache-Control": "no-store" } });
});
