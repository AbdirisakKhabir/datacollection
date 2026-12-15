import { responseFilterSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { qualitySummary } from "@/server/services/data-quality";

export const GET = route(async (req) => {
  const actor = await requirePermission("data_quality.view");
  return json({ data: await qualitySummary(actor, parseQuery(req, responseFilterSchema)) });
});
