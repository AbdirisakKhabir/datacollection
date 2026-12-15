import { publishSchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { publishSurvey } from "@/server/services/survey-publishing";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const actor = await requirePermission("surveys.publish");
  const { changeNote } = await parseBody(req, publishSchema);
  return json(await publishSurvey(actor, (await params).id, changeNote));
});
