import { json, route } from "@/server/http";
import { parseColumn } from "@/lib/crosstab-column";
import { resultsContext } from "@/server/analytics/route-context";
import { deliverExport } from "@/server/security/exports";
import { XLSX_TYPE } from "@/server/services/report-excel";
import { exportCrosstab } from "@/server/services/results-export";

/** One cross-tab as Excel; returns a 10-minute single-use { downloadUrl } (Phase 7 §9.2). */
export const GET = route<{ id: string }>(async (req, { params }) => {
  const { user, scope, survey, filters, language } = await resultsContext(req, (await params).id, "reports.export");
  const p = req.nextUrl.searchParams;
  const input = { rowKey: p.get("rowKey") ?? "", column: parseColumn(p.get("column") ?? ""), filters };
  const { buffer, filename } = await exportCrosstab(user, scope, survey, input, language, p.get("reason"));
  return json({ data: await deliverExport(user, { filename, contentType: XLSX_TYPE, body: buffer }) }, { headers: { "Cache-Control": "no-store" } });
});
