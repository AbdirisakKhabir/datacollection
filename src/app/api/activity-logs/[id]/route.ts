import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { getActivityLog } from "@/server/services/activity-log";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  await requirePermission("activity_log.view");
  return json({ data: await getActivityLog((await params).id) });
});
