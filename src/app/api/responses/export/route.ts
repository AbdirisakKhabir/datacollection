import { z } from "zod";
import { responseExportQuerySchema } from "@/lib/validation/response";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { deliverExport } from "@/server/security/exports";
import { csvStream, prepareExport, xlsxStream } from "@/server/services/response-export";

const reasonSchema = z.object({ reason: z.string().trim().max(255).optional() });

/**
 * One survey's responses as Excel or CSV (spec §10.4). Phase 7 §9.2: the
 * file is built (watermarked), stored encrypted, and a single-use link that
 * works for 10 minutes is returned: { downloadUrl }.
 */
export const GET = route(async (req) => {
  const actor = await requirePermission("responses.export");
  const q = parseQuery(req, responseExportQuerySchema);
  const { reason } = reasonSchema.parse({ reason: req.nextUrl.searchParams.get("reason") ?? undefined });
  const prepared = await prepareExport(actor, q, { reason });
  const body = q.format === "csv" ? await csvStream(prepared) : xlsxStream(prepared);
  const contentType = q.format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return json({ data: await deliverExport(actor, { filename: prepared.filename, contentType, body, rows: prepared.total }) }, { headers: { "Cache-Control": "no-store", "X-Total-Count": String(prepared.total) } });
});
