import { cronRoute } from "@/server/cron/track";
import { runCleanup } from "@/server/services/privacy";

// Called every night at 02:00: retention clean-up, old notifications and cron runs, expired files.
//   0 2 * * * curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/cleanup
export const POST = cronRoute("cleanup", () => runCleanup());
