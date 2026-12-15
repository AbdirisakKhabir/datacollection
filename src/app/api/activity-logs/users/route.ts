import { requirePermission } from "@/server/authorize";
import { json, route } from "@/server/http";
import { activityLogUsers } from "@/server/services/activity-log";

/** Users who appear in the log, for the filter dropdown. */
export const GET = route(async () => {
  await requirePermission("activity_log.view");
  return json({ data: await activityLogUsers() });
});
