import { markReadSchema } from "@/lib/validation/notifications";
import { requireUser } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { markRead } from "@/server/services/notifications";

/** Body: { ids } or { all: true }. Only the user's own notifications. */
export const POST = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const body = await parseBody(req, markReadSchema);
  return json({ data: { updated: await markRead(user.id, body) } });
});
