import { json, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { getQuestions } from "@/server/services/results";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const { scope, survey, filters, language } = await resultsContext(req, (await params).id);
  return json({ data: await getQuestions(scope, survey, filters, language) });
});
