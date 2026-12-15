import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listDevices } from "@/server/services/field-devices";

export const GET = route(async () => {
  const user = await requirePermission("field_assignments.view");
  return json({ data: await listDevices(user) });
});
