import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { unlockUser } from "@/server/services/users";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("users.update");
  return json({ data: await unlockUser(actor, (await params).id) });
});
