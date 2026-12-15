import { json, route } from "@/server/http";
import { NotFoundError } from "@/server/errors";
import { msg } from "@/server/messages";
import { resultsContext } from "@/server/analytics/route-context";
import { getQuestions } from "@/server/services/results";

export const GET = route<{ id: string; key: string }>(async (req, { params }) => {
  const { id, key } = await params;
  const { scope, survey, filters, language } = await resultsContext(req, id);
  const q = (await getQuestions(scope, survey, filters, language)).find((x) => x.key === key);
  if (!q) throw new NotFoundError(msg("api.questionNotFound"));
  return json({ data: q });
});
