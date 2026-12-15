import { stringify } from "csv-stringify/sync";
import { activityLogFilterSchema } from "@/lib/validation/activity-log";
import { requirePermission } from "@/server/authorize";
import { ValidationError } from "@/server/errors";
import { json, parseQuery, route } from "@/server/http";
import { msg } from "@/server/messages";
import { csvWatermarkLine, deliverExport, exportGate } from "@/server/security/exports";
import { safeCsvRow } from "@/server/security/spreadsheet-safe";
import { countActivityLogs, iterateActivityLogs, logActivity } from "@/server/services/activity-log";

const EXPORT_LIMIT = 50_000;
const COLUMNS = ["date", "user", "module", "action", "subject", "description", "ipAddress", "changes"];

/** The activity log as CSV; returns a 10-minute single-use { downloadUrl } (Phase 7 §9.2). */
export const GET = route(async (req) => {
  const actor = await requirePermission("activity_log.export");
  const filter = parseQuery(req, activityLogFilterSchema);

  const total = await countActivityLogs(filter);
  if (total > EXPORT_LIMIT) {
    throw new ValidationError(
      { dateFrom: [msg("api.exportTooLarge", { limit: EXPORT_LIMIT.toLocaleString("en") })] },
      msg("api.exportTooLarge", { limit: EXPORT_LIMIT.toLocaleString("en") }),
    );
  }
  const { watermark, reason } = await exportGate(actor, { kind: "activity_log", rows: total, reason: req.nextUrl.searchParams.get("reason") });

  await logActivity(
    {
      action: "exported",
      module: "activity_log",
      description: msg("activity.activity_log.exported", { count: total.toLocaleString("en") }),
      changes: { filters: JSON.parse(JSON.stringify(filter)), rows: total, ...(reason ? { reason } : {}) },
    },
    { actor: { id: actor.id, name: actor.name } },
  );

  const parts: string[] = ["﻿", await csvWatermarkLine(watermark), stringify([COLUMNS])];
  for await (const rows of iterateActivityLogs(filter)) {
    parts.push(
      stringify(
        rows.map((r) =>
          safeCsvRow({
            date: r.createdAt.toISOString(),
            user: r.userName,
            module: r.module,
            action: r.action,
            subject: r.subjectLabel ?? "",
            description: r.description,
            ipAddress: r.ipAddress ?? "",
            changes: r.changes ? JSON.stringify(r.changes) : "",
          }),
        ),
        { columns: COLUMNS },
      ),
    );
  }
  const stamp = new Date().toISOString().slice(0, 10);
  const file = await deliverExport(actor, { filename: `activity-log-${stamp}.csv`, contentType: "text/csv; charset=utf-8", body: Buffer.from(parts.join(""), "utf8"), rows: total });
  return json({ data: file }, { headers: { "Cache-Control": "no-store" } });
});
