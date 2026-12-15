import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { duplicateSurvey } from "@/server/services/surveys";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.create");
  return json({ data: await duplicateSurvey(actor, (await params).id) }, { status: 201 });
});
