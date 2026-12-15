import { crosstabSchema } from "@/lib/validation/analytics";
import { json, parseBody, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { getCrosstab, languageFor } from "@/server/services/results";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const { scope, survey } = await resultsContext(req, (await params).id);
  const input = await parseBody(req, crosstabSchema);
  return json({ data: await getCrosstab(scope, survey, input, languageFor(survey, input.language)) });
});
