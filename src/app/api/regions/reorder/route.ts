import { reorderRegionsSchema } from "@/lib/validation/region";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { reorderRegions } from "@/server/services/regions";

export const POST = route(async (req) => {
  const user = await requirePermission("regions.update");
  const { ids } = await parseBody(req, reorderRegionsSchema);
  await reorderRegions(user, ids);
  return json({ data: { ok: true } });
});
