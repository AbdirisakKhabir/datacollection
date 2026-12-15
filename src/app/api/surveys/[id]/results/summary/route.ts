import { json, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { getSummary } from "@/server/services/results";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const { scope, survey, filters, language } = await resultsContext(req, (await params).id);
  const p = req.nextUrl.searchParams;
  return json({ data: await getSummary(scope, survey, filters, language, { npsKey: p.get("npsKey") ?? undefined, csatKey: p.get("csatKey") ?? undefined }) });
});
