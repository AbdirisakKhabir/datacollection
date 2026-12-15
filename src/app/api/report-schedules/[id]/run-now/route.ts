import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { runScheduleNow } from "@/server/services/report-schedules";

export const POST = route<{ id: string }>(async (_req, { params }) => {
  const user = await requirePermission("reports.export");
  return json({ data: await runScheduleNow(user, (await params).id) });
});
