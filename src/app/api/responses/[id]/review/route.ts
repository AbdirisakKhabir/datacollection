import { reviewSchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { reviewResponses } from "@/server/services/data-quality";
import { getResponse } from "@/server/services/responses";

/** Approve or reject one response. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("data_quality.approve");
  const { id } = await params;
  await reviewResponses(actor, [id], await parseBody(req, reviewSchema));
  return json({ data: await getResponse(actor, id) });
});
