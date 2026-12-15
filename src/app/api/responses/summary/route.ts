import { responseFilterSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { responseSummary } from "@/server/services/responses";

export const GET = route(async (req) => {
  const actor = await requirePermission("responses.view");
  return json({ data: await responseSummary(actor, parseQuery(req, responseFilterSchema)) });
});
