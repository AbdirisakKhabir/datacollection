import { json, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { deliverExport } from "@/server/security/exports";
import { XLSX_TYPE } from "@/server/services/report-excel";
import { exportResults } from "@/server/services/results-export";

/** All results as Excel; returns a 10-minute single-use { downloadUrl } (Phase 7 §9.2). */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const { user, scope, survey, filters, language } = await resultsContext(req, (await params).id, "reports.export");
  const { buffer, filename } = await exportResults(user, scope, survey, filters, language, req.nextUrl.searchParams.get("reason"));
  return json({ data: await deliverExport(user, { filename, contentType: XLSX_TYPE, body: buffer }) }, { headers: { "Cache-Control": "no-store" } });
});
