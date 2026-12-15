import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listUserSessions } from "@/server/security/sessions";

/** A user's active sessions (user details › Sessions). */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("security.view");
  return json({ data: await listUserSessions((await params).id, actor.sessionId) }, { headers: { "Cache-Control": "no-store" } });
});
