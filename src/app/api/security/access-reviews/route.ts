import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getReview, listReviews, startReview } from "@/server/security/access-reviews";

export const GET = route(async () => {
  await requirePermission("security.view");
  return json({ data: await listReviews() }, { headers: { "Cache-Control": "no-store" } });
});

/** Start an access review now (one open review at a time). */
export const POST = route(async () => {
  const actor = await requirePermission("security.update");
  const review = await startReview(actor);
  return json({ data: await getReview(review.id) }, { status: 201 });
});
