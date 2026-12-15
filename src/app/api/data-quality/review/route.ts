import { bulkReviewSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { reviewResponses } from "@/server/services/data-quality";

/** Approve or reject up to 100 responses at once. */
export const POST = route(async (req) => {
  const actor = await requirePermission("data_quality.approve");
  const { ids, ...input } = await parseBody(req, bulkReviewSchema);
  return json({ data: await reviewResponses(actor, [...new Set(ids)], input) });
});
