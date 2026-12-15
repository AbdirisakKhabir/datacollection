import { primaryAnalysisQuerySchema } from "@/lib/validation/analytics";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { deliverExport } from "@/server/security/exports";
import { exportPrimaryAnalysis } from "@/server/services/analysis-reports";
import { XLSX_TYPE } from "@/server/services/report-excel";

/** Primary analysis as Excel; returns a 10-minute single-use { downloadUrl } (Phase 7 §9.2). */
export const GET = route(async (req) => {
  const user = await requirePermission("reports.export");
  const { buffer, filename } = await exportPrimaryAnalysis(user, parseQuery(req, primaryAnalysisQuerySchema), req.nextUrl.searchParams.get("reason"));
  return json({ data: await deliverExport(user, { filename, contentType: XLSX_TYPE, body: buffer }) }, { headers: { "Cache-Control": "no-store" } });
});
