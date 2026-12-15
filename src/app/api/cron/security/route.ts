import type { NextRequest } from "next/server";
import { cronRoute, type CronName } from "@/server/cron/track";
import { runSecurityJob } from "@/server/security/jobs";

const jobOf = (req: NextRequest): CronName => {
  const task = req.nextUrl.searchParams.get("task");
  return task === "nightly" ? "security-nightly" : task === "summary" ? "security-summary" : "security";
};

/**
 * Phase 7 security jobs (CRON_SECRET):
 * - every 5 minutes: suspicious-activity detectors, expired export files;
 * - ?task=nightly (02:30): activity log chain check, unused accounts, access review start, old security events;
 * - ?task=summary (08:00): the daily security summary e-mail.
 */
export const POST = cronRoute(jobOf, (req) => runSecurityJob(jobOf(req)));
