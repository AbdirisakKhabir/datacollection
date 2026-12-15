import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { listRuns } from "@/server/services/report-runs";

export const GET = route(async (req) => {
  const user = await requirePermission("reports.view");
  return json({ data: await listRuns(user, req.nextUrl.searchParams.get("reportId") ?? undefined) });
});
