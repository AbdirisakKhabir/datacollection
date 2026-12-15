import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getReview } from "@/server/security/access-reviews";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requirePermission("security.view");
  return json({ data: await getReview((await params).id) }, { headers: { "Cache-Control": "no-store" } });
});
