import { createRoleSchema } from "@/lib/validation/role";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { createRole, listRoles } from "@/server/services/roles";

export const GET = route(async () => {
  await requirePermission("roles.view");
  return json({ data: await listRoles() });
});

export const POST = route(async (req) => {
  const actor = await requirePermission("roles.create");
  const input = await parseBody(req, createRoleSchema);
  return json({ data: await createRole(actor, input) }, { status: 201 });
});
