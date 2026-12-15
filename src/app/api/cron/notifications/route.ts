import { cronRoute } from "@/server/cron/track";
import { runNotificationJobs } from "@/server/services/notification-jobs";

// Called every hour: time-based notifications (spec Phase 6 §6.2).
//   0 * * * * curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/notifications
export const POST = cronRoute("notifications", () => runNotificationJobs());
