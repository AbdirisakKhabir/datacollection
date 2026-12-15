import { userStatusSchema } from "@/lib/validation/user";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { setUserStatus } from "@/server/services/users";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("users.update");
  const { status } = await parseBody(req, userStatusSchema);
  return json({ data: await setUserStatus(actor, (await params).id, status) });
});
