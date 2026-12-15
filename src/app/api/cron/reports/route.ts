import { cronRoute } from "@/server/cron/track";
import { runReportCron } from "@/server/services/report-schedules";

// Called every 5 minutes: due scheduled reports, retries, expired files.
//   curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/reports
export const POST = cronRoute("reports", () => runReportCron());
