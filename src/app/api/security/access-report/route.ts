import { z } from "zod";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { accessReport } from "@/server/security/access-reviews";
import { accessReportWorkbook } from "@/server/security/access-report-xlsx";
import { deliverExport, exportGate } from "@/server/security/exports";
import { XLSX_TYPE } from "@/server/services/report-excel";

const schema = z.object({
  view: z.enum(["user", "permission", "changes"]).catch("user"),
  format: z.enum(["json", "xlsx"]).catch("json"),
  dateFrom: z.coerce.date().optional().catch(undefined),
  dateTo: z.coerce.date().optional().catch(undefined),
});

/** "Who can do what" (Phase 7 §4.3). Excel needs step-up and uses the export link. */
export const GET = route(async (req) => {
  const actor = await requirePermission("security.view");
  const q = parseQuery(req, schema);
  const report = await accessReport(q.view, { from: q.dateFrom, to: q.dateTo });
  if (q.format === "json") return json({ data: report }, { headers: { "Cache-Control": "no-store" } });
  const { watermark } = await exportGate(actor, { kind: "access_report", rows: report.rows.length, reason: req.nextUrl.searchParams.get("reason") });
  const buffer = await accessReportWorkbook(report, watermark);
  const stamp = new Date().toISOString().slice(0, 10);
  return json({ data: await deliverExport(actor, { filename: `Access report ${q.view} ${stamp}.xlsx`, contentType: XLSX_TYPE, body: buffer, rows: report.rows.length }) });
});
