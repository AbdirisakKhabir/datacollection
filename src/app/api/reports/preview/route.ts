import { reportSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { scopeOf } from "@/server/analytics/countable";
import { json, parseBody, route } from "@/server/http";
import { buildReportData } from "@/server/services/report-data";

/** Live preview of an unsaved report in the builder. */
export const POST = route(async (req) => {
  const user = await requirePermission("reports.view");
  const input = await parseBody(req, reportSchema);
  return json({ data: await buildReportData(scopeOf(user), { ...input, subtitle: input.subtitle ?? null }, user.name) });
});
