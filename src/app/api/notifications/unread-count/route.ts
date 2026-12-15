import { requireUser } from "@/server/authorize";
import { json, route } from "@/server/http";
import { unreadCount } from "@/server/services/notifications";

export const GET = route(async () => {
  const user = await requireUser({ allowPasswordChange: true });
  return json({ data: { count: await unreadCount(user.id) } }, { headers: { "Cache-Control": "no-store" } });
});
