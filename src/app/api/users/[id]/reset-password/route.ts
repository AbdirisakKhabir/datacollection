import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { resetPassword } from "@/server/services/users";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("users.update");
  return json(await resetPassword(actor, (await params).id));
});
