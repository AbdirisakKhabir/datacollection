import { createSurveySchema, surveyListQuerySchema } from "@/lib/validation/survey";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, parseQuery, route } from "@/server/http";
import { createSurvey, listSurveys } from "@/server/services/surveys";

export const GET = route(async (req) => {
  const user = await requirePermission("surveys.view");
  return json(await listSurveys(user, parseQuery(req, surveyListQuerySchema)));
});

export const POST = route(async (req) => {
  const actor = await requirePermission("surveys.create");
  const input = await parseBody(req, createSurveySchema);
  return json({ data: await createSurvey(actor, input) }, { status: 201 });
});
