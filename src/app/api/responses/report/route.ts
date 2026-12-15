import { responseFilterSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { responseReport } from "@/server/services/response-report";

export const GET = route(async (req) => {
  const actor = await requirePermission("reports.view");
  return json({ data: await responseReport(actor, parseQuery(req, responseFilterSchema)) });
});
