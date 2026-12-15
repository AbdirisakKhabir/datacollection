import { responseListQuerySchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { listResponses } from "@/server/services/responses";

export const GET = route(async (req) => {
  const actor = await requirePermission("responses.view");
  return json(await listResponses(actor, parseQuery(req, responseListQuerySchema)));
});
