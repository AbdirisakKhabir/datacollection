import { notificationListSchema } from "@/lib/validation/notifications";
import { requireUser } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { listNotifications } from "@/server/services/notifications";

/** The signed-in user's own notifications. */
export const GET = route(async (req) => {
  const user = await requireUser({ allowPasswordChange: true });
  const q = parseQuery(req, notificationListSchema);
  return json(await listNotifications(user.id, { unread: Boolean(q.unread), type: q.type, page: q.page, perPage: q.perPage }));
});
