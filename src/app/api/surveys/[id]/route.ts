import { updateSurveySchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteSurvey, getSurvey, updateSurvey } from "@/server/services/surveys";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("surveys.view");
  return json({ data: await getSurvey(user, (await params).id) });
});

export const PATCH = route<Params>(async (req, { params }) => {
  const actor = await requirePermission("surveys.update");
  const input = await parseBody(req, updateSurveySchema);
  return json({ data: await updateSurvey(actor, (await params).id, input) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const actor = await requirePermission("surveys.delete");
  await deleteSurvey(actor, (await params).id);
  return json({ message: "ok" });
});
