import { rolePermissionsSchema } from "@/lib/validation/role";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { setRolePermissions } from "@/server/services/roles";

export const PUT = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("roles.update");
  const { permissions } = await parseBody(req, rolePermissionsSchema);
  return json(await setRolePermissions(actor, (await params).id, permissions));
});
