import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { validateForPublish } from "@/server/services/survey-publishing";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("surveys.view");
  return json(await validateForPublish(user, (await params).id));
});
