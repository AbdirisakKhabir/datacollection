import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { permissionMatrix } from "@/server/services/roles";

export const GET = route(async () => {
  await requirePermission("roles.view");
  return json({ data: permissionMatrix() });
});
