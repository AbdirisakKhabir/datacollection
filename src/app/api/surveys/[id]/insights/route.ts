import { resultsContext } from "@/server/analytics/route-context";
import { json, route } from "@/server/http";
import { getInsights } from "@/server/services/results";

/** Data analysis and insights for one survey (same filters as Results). Works for every survey, with or without a score question. */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const { scope, survey, filters, language } = await resultsContext(req, (await params).id, "reports.view");
  const key = (name: string) => {
    const v = req.nextUrl.searchParams.get(name);
    return v && /^[\w-]{1,60}$/.test(v) ? v : null;
  };
  // target = the score question (optional: without one the answers are still analysed); option = the answer counted for yes/no and choices.
  const data = await getInsights(scope, survey, filters, language, key("target"), key("option"));
  return json({ data }, { headers: { "Cache-Control": "private, no-store" } });
});
