import { responseListQuerySchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { listResponses } from "@/server/services/responses";

/** Completed responses for review; flagged ones unless a quality filter is given. */
export const GET = route(async (req) => {
  const actor = await requirePermission("data_quality.view");
  const q = parseQuery(req, responseListQuerySchema);
  return json(await listResponses(actor, { ...q, status: "COMPLETED", quality: q.quality ?? "FLAGGED" }));
});
