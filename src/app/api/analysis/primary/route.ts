import { primaryAnalysisQuerySchema } from "@/lib/validation/analytics";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { getPrimaryAnalysis } from "@/server/services/analysis-reports";

export const GET = route(async (req) => {
  const user = await requirePermission("reports.view");
  return json({ data: await getPrimaryAnalysis(user, parseQuery(req, primaryAnalysisQuerySchema)) });
});
