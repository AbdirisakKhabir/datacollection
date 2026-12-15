import { requirePermission } from "@/server/authorize";
import { endSessions } from "@/server/security/session-admin";
import { json, route } from "@/server/http";

/** End one session of another user (security.update + step-up). */
export const DELETE = route<{ id: string; sid: string }>(async (_req, { params }) => {
  const actor = await requirePermission("security.update");
  const { id, sid } = await params;
  return json({ data: await endSessions(actor, [sid], id) });
});
