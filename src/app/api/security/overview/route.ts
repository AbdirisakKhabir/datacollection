import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { overview } from "@/server/security/center";

export const GET = route(async () => {
  await requirePermission("security.view");
  return json({ data: await overview() }, { headers: { "Cache-Control": "no-store" } });
});
