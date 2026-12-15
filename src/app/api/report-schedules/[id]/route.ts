import { scheduleSchema } from "@/lib/validation/report";
import { requirePermission } from "@/server/authorize";
import { json, parseBody, route } from "@/server/http";
import { deleteSchedule, updateSchedule } from "@/server/services/report-schedules";

type Params = { id: string };

export const PATCH = route<Params>(async (req, { params }) => {
  const user = await requirePermission("reports.export");
  return json({ data: await updateSchedule(user, (await params).id, await parseBody(req, scheduleSchema)) });
});

export const DELETE = route<Params>(async (_req, { params }) => {
  const user = await requirePermission("reports.export");
  await deleteSchedule(user, (await params).id);
  return new Response(null, { status: 204 });
});
