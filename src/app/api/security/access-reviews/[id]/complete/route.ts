import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { completeReview } from "@/server/security/access-reviews";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("security.update");
  return json({ data: await completeReview(actor, (await params).id) });
});
