import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { systemStatus } from "@/server/services/system-health";

export const GET = route(async () => {
  await requirePermission("settings.view");
  return json({ data: await systemStatus() }, { headers: { "Cache-Control": "no-store" } });
});
