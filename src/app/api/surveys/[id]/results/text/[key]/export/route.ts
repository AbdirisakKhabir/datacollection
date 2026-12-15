import { textQuerySchema } from "@/lib/validation/analytics";
import { json, parseQuery, route } from "@/server/http";
import { resultsContext } from "@/server/analytics/route-context";
import { deliverExport } from "@/server/security/exports";
import { XLSX_TYPE } from "@/server/services/report-excel";
import { exportTexts } from "@/server/services/results-export";

/** Text answers of one question as Excel; returns a 10-minute single-use { downloadUrl } (Phase 7 §9.2). */
export const GET = route<{ id: string; key: string }>(async (req, { params }) => {
  const { id, key } = await params;
  const { user, scope, survey } = await resultsContext(req, id, "reports.export");
  const { buffer, filename } = await exportTexts(user, scope, survey, key, parseQuery(req, textQuerySchema), req.nextUrl.searchParams.get("reason"));
  return json({ data: await deliverExport(user, { filename, contentType: XLSX_TYPE, body: buffer }) }, { headers: { "Cache-Control": "no-store" } });
});
