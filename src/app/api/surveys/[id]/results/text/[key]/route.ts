import { textQuerySchema } from "@/lib/validation/analytics";
import { json, parseQuery, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { getTextAnswers } from "@/server/services/results";

export const GET = route<{ id: string; key: string }>(async (req, { params }) => {
  const { id, key } = await params;
  const { scope, survey } = await resultsContext(req, id);
  return json(await getTextAnswers(scope, survey, key, parseQuery(req, textQuerySchema)));
});
