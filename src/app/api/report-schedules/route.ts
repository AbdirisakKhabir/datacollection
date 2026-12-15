import { scheduleSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { createSchedule, listSchedules } from "@/server/services/report-schedules";

export const GET = route(async () => {
  const user = await requirePermission("reports.view");
  return json({ data: await listSchedules(user) });
});

export const POST = route(async (req) => {
  const user = await requirePermission("reports.export");
  return json({ data: await createSchedule(user, await parseBody(req, scheduleSchema)) }, { status: 201 });
});
