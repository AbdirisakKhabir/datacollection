import { cronRoute } from "@/server/cron/track";
import { runStatusCron } from "@/server/services/survey-publishing";

/**
 * Called every minute by the server's cron:
 *   * * * * * curl -s -X POST -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron/survey-status
 */
export const POST = cronRoute("survey-status", () => runStatusCron());
