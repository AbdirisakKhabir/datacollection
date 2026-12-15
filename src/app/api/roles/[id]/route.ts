import { updateRoleSchema } from "@/lib/validation/role";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteRole, getRole, updateRole } from "@/server/services/roles";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  await requirePermission("roles.view");
  return json({ data: await getRole((await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("roles.update");
  const input = await parseBody(req, updateRoleSchema);
  return json({ data: await updateRole(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("roles.delete");
  await deleteRole(actor, (await params).id);
  return json({ message: "ok" });
});
