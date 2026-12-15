import { readFile } from "node:fs/promises";
import path from "node:path";
import { CRON_JOBS, type CronName } from "../cron/track";
import { db } from "../db";
import { msg } from "../messages";
import { mailConfigured, mailStatus } from "./mailer";
import { notify } from "./notifications";

/**
 * System health (spec Phase 6 §8): jobs, database, email, storage, queues
 * and backups for the System page, and the check that warns Super Admins
 * when a scheduled job stops running or keeps failing.
 */

const startedAt = new Date();
const MINUTE = 60_000;

export interface JobHealth {
  name: CronName;
  lastStartedAt: string | null;
  lastFinishedAt: string | null;
  lastSuccess: boolean | null;
  lastMessage: string | null;
  durationMs: number | null;
  failuresInRow: number;
  late: boolean;
  /** Never ran (e.g. a fresh install before cron is set up). */
  neverRan: boolean;
}

export async function jobsHealth(now = new Date()): Promise<JobHealth[]> {
  return Promise.all(
    (Object.keys(CRON_JOBS) as CronName[]).map(async (name) => {
      const runs = await db.cronRun.findMany({ where: { name }, orderBy: { startedAt: "desc" }, take: 5 });
      const last = runs[0];
      let failuresInRow = 0;
      for (const r of runs) {
        if (r.success === false) failuresInRow++;
        else if (r.success === true) break;
      }
      const late = !last || now.getTime() - last.startedAt.getTime() > CRON_JOBS[name].lateAfterMinutes * MINUTE;
      return {
        name,
        lastStartedAt: last?.startedAt.toISOString() ?? null,
        lastFinishedAt: last?.finishedAt?.toISOString() ?? null,
        lastSuccess: last?.success ?? null,
        lastMessage: last?.message ?? null,
        durationMs: last?.finishedAt ? last.finishedAt.getTime() - last.startedAt.getTime() : null,
        failuresInRow,
        late,
        neverRan: !last,
      };
    }),
  );
}

/**
 * system_job_failed for Super Admins: a job that ran before but hasn't run
 * in time, or failed 3 times in a row. One notification per job per hour.
 */
export async function checkJobsHealth(now = new Date()) {
  const hour = now.toISOString().slice(0, 13);
  let sent = 0;
  for (const j of await jobsHealth(now)) {
    if (j.neverRan) continue;
    const problem = j.failuresInRow >= 3 ? "failing" : j.late ? "late" : null;
    if (!problem) continue;
    sent += await notify({
      type: "system_job_failed",
      superAdminsOnly: true,
      title: msg(`notifications.messages.system_job_failed.${problem}Title`, { job: j.name }),
      body: problem === "failing" ? msg("notifications.messages.system_job_failed.failingBody", { count: j.failuresInRow, error: j.lastMessage ?? "" }) : msg("notifications.messages.system_job_failed.lateBody", { since: j.lastStartedAt?.slice(0, 16).replace("T", " ") ?? "—" }),
      link: "/admin/system",
      dedupeKey: `system_job_failed:${j.name}:${problem}:${hour}`,
    });
  }
  return sent;
}

/** The status file written by deploy/scripts/backup.sh. */
async function backupStatus() {
  const file = process.env.BACKUP_STATUS_FILE || path.join(process.cwd(), "storage", "backup-status.json");
  try {
    const raw = JSON.parse(await readFile(file, "utf8")) as { date?: string; size?: number; result?: string; message?: string };
    return { date: raw.date ?? null, sizeBytes: raw.size ?? null, result: raw.result ?? null, message: raw.message ?? null };
  } catch {
    return null;
  }
}

async function storageUsage() {
  const reports = await db.reportRun.aggregate({ where: { filePath: { not: null } }, _sum: { fileSize: true }, _count: { id: true } });
  return { reportBytes: reports._sum.fileSize ?? 0, reportFiles: reports._count.id };
}

/** Everything the System page shows. Reads only; no personal data. */
export async function systemStatus(now = new Date()) {
  const dbStart = Date.now();
  let database: { ok: boolean; ms: number; sizeBytes: number | null; responses: number | null };
  try {
    const [size] = await db.$queryRaw<{ size: bigint | number | null }[]>`
      SELECT SUM(data_length + index_length) AS size FROM information_schema.tables WHERE table_schema = DATABASE()`;
    const responses = await db.response.count({ where: { deletedAt: null } });
    database = { ok: true, ms: Date.now() - dbStart, sizeBytes: size?.size == null ? null : Number(size.size), responses };
  } catch {
    database = { ok: false, ms: Date.now() - dbStart, sizeBytes: null, responses: null };
  }
  const [jobs, emailOn, lastEmail, reportsWaiting, openIssues, flagged, backup, storage, errors24h] = await Promise.all([
    jobsHealth(now),
    mailConfigured(),
    db.notification.findFirst({ where: { emailedAt: { not: null } }, orderBy: { emailedAt: "desc" }, select: { emailedAt: true } }),
    db.reportRun.count({ where: { status: { in: ["PENDING", "RUNNING"] } } }),
    db.fieldUploadIssue.count({ where: { status: "OPEN" } }),
    db.response.count({ where: { qualityStatus: "FLAGGED", deletedAt: null, isTest: false } }),
    backupStatus(),
    storageUsage(),
    db.cronRun.count({ where: { success: false, startedAt: { gte: new Date(now.getTime() - 24 * 60 * MINUTE) } } }),
  ]);
  const lastSent = [mailStatus.lastSentAt, lastEmail?.emailedAt ?? null].filter((d): d is Date => Boolean(d)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  return {
    app: {
      version: process.env.APP_VERSION || "1.0.0",
      environment: process.env.APP_ENV || (process.env.NODE_ENV === "production" ? "production" : "development"),
      serverTime: now.toISOString(),
      startedAt: startedAt.toISOString(),
      uptimeSeconds: Math.round((now.getTime() - startedAt.getTime()) / 1000),
    },
    database,
    jobs,
    email: { configured: emailOn, lastSentAt: lastSent?.toISOString() ?? null, lastError: mailStatus.lastError, lastErrorAt: mailStatus.lastErrorAt?.toISOString() ?? null },
    storage,
    queues: { reportsWaiting, openUploadIssues: openIssues, flaggedWaiting: flagged },
    backup,
    errors: { failedJobs24h: errors24h, trackerUrl: process.env.SENTRY_PROJECT_URL || null, trackerOn: Boolean(process.env.SENTRY_DSN) },
  };
}
