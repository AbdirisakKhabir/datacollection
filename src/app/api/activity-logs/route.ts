import { activityLogListQuerySchema } from "@/lib/validation/activity-log";
import { requirePermission } from "@/server/authorize";
import { json, parseQuery, route } from "@/server/http";
import { listActivityLogs } from "@/server/services/activity-log";

export const GET = route(async (req) => {
  await requirePermission("activity_log.view");
  return json(await listActivityLogs(parseQuery(req, activityLogListQuerySchema)));
});
