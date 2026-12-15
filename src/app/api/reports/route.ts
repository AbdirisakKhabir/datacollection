import { reportSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { createReport, listReports } from "@/server/services/reports";

export const GET = route(async () => {
  const user = await requirePermission("reports.view");
  return json({ data: await listReports(user) });
});

export const POST = route(async (req) => {
  const user = await requirePermission("reports.export");
  return json({ data: await createReport(user, await parseBody(req, reportSchema)) }, { status: 201 });
});
