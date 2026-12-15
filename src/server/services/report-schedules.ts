import type { Prisma, ReportFormat } from "@/generated/prisma/client";
import type { ScheduleInput } from "@/lib/validation/report";
import type { CurrentUser } from "../authorize";
import { scopeOf } from "../analytics/countable";
import { nextRunAt } from "../analytics/schedule";
import { db } from "../db";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { storage } from "../storage";
import { logActivity, type Actor } from "./activity-log";
import { allowedEmailDomains, mailConfigured, sendMail } from "./mailer";
import { buildReportData } from "./report-data";
import { executeRun } from "./report-runs";
import { reportFilename } from "./report-render";
import { getReport, isAdmin, visibleWhere } from "./reports";

/** Scheduled reports (spec §9.4). */

const SYSTEM: Actor = { id: null, name: "System" };
const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Attachments above this size are replaced by a download link. */
const MAX_ATTACH = 10 * 1024 * 1024;
/** A claim older than this is considered abandoned (crashed run). */
const STALE_LOCK_MS = 15 * 60_000;
/** Retry delays after the 1st and 2nd failure. */
const RETRY_MS = [5 * 60_000, 30 * 60_000];

export function describeTiming(s: { frequency: string; dayOfWeek?: number | null; dayOfMonth?: number | null; timeOfDay: string }) {
  if (s.frequency === "DAILY") return msg("reports.schedule.daily", { time: s.timeOfDay });
  if (s.frequency === "WEEKLY") return msg("reports.schedule.weekly", { day: DAYS[s.dayOfWeek ?? 1], time: s.timeOfDay });
  return msg("reports.schedule.monthly", { day: s.dayOfMonth ?? 1, time: s.timeOfDay });
}

async function checkRecipients(user: CurrentUser, input: ScheduleInput) {
  const errors: Record<string, string[]> = {};
  const ids = [...new Set(input.recipientUserIds)];
  if (ids.length) {
    const found = await db.user.count({ where: { id: { in: ids }, status: "ACTIVE", deletedAt: null } });
    if (found !== ids.length) errors.recipientUserIds = [msg("api.recipientsInactive")];
  }
  if (input.externalEmails.length) {
    if (!isAdmin(user)) errors.externalEmails = [msg("api.externalEmailsAdminOnly")];
    else {
      const domains = await allowedEmailDomains();
      const bad = input.externalEmails.filter((e) => !domains.includes(e.split("@")[1] ?? ""));
      if (bad.length) errors.externalEmails = [msg("api.externalEmailDomain", { emails: bad.join(", "), domains: domains.join(", ") })];
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

const include = {
  report: { select: { id: true, title: true, survey: { select: { code: true, status: true } } } },
  owner: { select: { id: true, name: true } },
  runs: { orderBy: { createdAt: "desc" as const }, take: 1, select: { id: true, status: true, createdAt: true, error: true } },
} satisfies Prisma.ReportScheduleInclude;

export async function listSchedules(user: CurrentUser) {
  return db.reportSchedule.findMany({ where: { report: visibleWhere(user) }, include, orderBy: { nextRunAt: "asc" } });
}

async function editable(user: CurrentUser, id: string) {
  const s = await db.reportSchedule.findFirst({ where: { id, report: visibleWhere(user) }, include });
  if (!s) throw new NotFoundError(msg("api.scheduleNotFound"));
  if (s.ownerId !== user.id && !isAdmin(user)) throw new ForbiddenError(msg("api.scheduleNotOwner"));
  return s;
}

const fields = (input: ScheduleInput) => ({
  frequency: input.frequency,
  dayOfWeek: input.frequency === "WEEKLY" ? input.dayOfWeek : null,
  dayOfMonth: input.frequency === "MONTHLY" ? input.dayOfMonth : null,
  timeOfDay: input.timeOfDay,
  formats: input.formats,
  recipientUserIds: [...new Set(input.recipientUserIds)],
  externalEmails: input.externalEmails,
  stopWhenClosed: input.stopWhenClosed,
  endsAt: input.endsAt ?? null,
  isActive: input.isActive,
});

const recipientsCount = (input: ScheduleInput) => new Set(input.recipientUserIds).size + input.externalEmails.length;

export async function createSchedule(user: CurrentUser, input: ScheduleInput, now = new Date()) {
  const report = await getReport(user, input.reportId);
  await checkRecipients(user, input);
  return db.$transaction(async (tx) => {
    const s = await tx.reportSchedule.create({ data: { ...fields(input), reportId: report.id, ownerId: user.id, nextRunAt: nextRunAt(input, now) }, include });
    await logActivity(
      {
        action: "schedule_created",
        module: "reports",
        subject: { type: "ReportSchedule", id: s.id, label: report.title },
        description: msg("activity.reports.schedule_created", { title: report.title, when: describeTiming(input), count: recipientsCount(input) }),
      },
      { tx, actor: user },
    );
    return s;
  });
}

export async function updateSchedule(user: CurrentUser, id: string, input: ScheduleInput, now = new Date()) {
  const before = await editable(user, id);
  await checkRecipients(user, input);
  return db.$transaction(async (tx) => {
    const s = await tx.reportSchedule.update({ where: { id }, data: { ...fields(input), nextRunAt: nextRunAt(input, now), lockedAt: null }, include });
    const paused = before.isActive && !input.isActive;
    const resumed = !before.isActive && input.isActive;
    await logActivity(
      {
        action: paused ? "schedule_paused" : "schedule_updated",
        module: "reports",
        subject: { type: "ReportSchedule", id, label: s.report.title },
        description: msg(paused ? "activity.reports.schedule_paused" : resumed ? "activity.reports.schedule_resumed" : "activity.reports.schedule_updated", { title: s.report.title }),
        changes: before.isActive !== input.isActive ? { isActive: { old: before.isActive, new: input.isActive } } : undefined,
      },
      { tx, actor: user },
    );
    return s;
  });
}

export async function deleteSchedule(user: CurrentUser, id: string) {
  const s = await editable(user, id);
  await db.$transaction(async (tx) => {
    await tx.reportSchedule.delete({ where: { id } });
    await logActivity(
      { action: "schedule_deleted", module: "reports", subject: { type: "ReportSchedule", id, label: s.report.title }, description: msg("activity.reports.schedule_deleted", { title: s.report.title }) },
      { tx, actor: user },
    );
  });
}

/* ------------------------------ running ------------------------------ */

type FullSchedule = Prisma.ReportScheduleGetPayload<{ include: { report: { include: { survey: { select: { status: true; code: true } } } }; owner: true } }>;

async function recipientsOf(s: FullSchedule) {
  const users = await db.user.findMany({ where: { id: { in: (s.recipientUserIds as string[]) ?? [] }, status: "ACTIVE", deletedAt: null }, select: { email: true } });
  return [...new Set([...users.map((u) => u.email), ...(((s.externalEmails as string[] | null) ?? []))])];
}

/** Emails the successful files of a schedule run (or a link when they're too big). */
async function deliver(s: FullSchedule, files: { runId: string; format: ReportFormat; buffer: Buffer }[]) {
  if (!files.length || !(await mailConfigured())) return null;
  const to = await recipientsOf(s);
  if (!to.length) return null;
  const owner = s.owner;
  const data = await buildReportData(
    scopeOf({ regionScope: owner.regionScope, regionIds: (await db.userRegion.findMany({ where: { userId: owner.id }, select: { regionId: true } })).map((r) => r.regionId) }),
    s.report,
    owner.name,
  );
  const total = files.reduce((a, f) => a + f.buffer.length, 0);
  const base = (process.env.AUTH_URL || "").replace(/\/$/, "");
  const lines = [
    msg("reports.email.intro", { title: s.report.title, period: data.rangeText }),
    "",
    msg("reports.email.completed", { n: data.summary.completed.toLocaleString("en") }),
    msg("reports.email.nps", { nps: data.summary.nps ? String(data.summary.nps.score) : "–" }),
    msg("reports.email.csat", { csat: data.summary.csat?.value != null ? `${data.summary.csat.value}%` : "–" }),
    "",
    total > MAX_ATTACH ? msg("reports.email.tooBig", { url: `${base}/reports?tab=history` }) : msg("reports.email.attached"),
  ];
  await sendMail({
    to,
    subject: msg("reports.email.subject", { title: s.report.title, frequency: msg(`reports.frequency.${s.frequency}`).toLowerCase() }),
    text: lines.join("\n"),
    attachments: total > MAX_ATTACH ? [] : files.map((f) => ({ filename: reportFilename(s.report.title, f.format), content: f.buffer, contentType: f.format === "PDF" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })),
  });
  await db.reportRun.updateMany({ where: { id: { in: files.map((f) => f.runId) } }, data: { emailedTo: to } });
  return to;
}

async function loadFull(id: string) {
  return db.reportSchedule.findUniqueOrThrow({ where: { id }, include: { report: { include: { survey: { select: { status: true, code: true } } } }, owner: true } });
}

/** Generates every format of a schedule once, emails them, logs the outcome. */
export async function runSchedule(scheduleId: string) {
  const s = await loadFull(scheduleId);
  const files: { runId: string; format: ReportFormat; buffer: Buffer }[] = [];
  const failures: string[] = [];
  for (const format of (s.formats as ReportFormat[]) ?? []) {
    const run = await db.reportRun.create({ data: { reportId: s.reportId, scheduleId: s.id, format } });
    try {
      const { file } = await executeRun(run.id, s.ownerId);
      files.push({ runId: run.id, format, buffer: file.buffer });
    } catch (e) {
      failures.push(e instanceof Error ? e.message : String(e));
      await db.reportRun.update({ where: { id: run.id }, data: { nextAttemptAt: new Date(Date.now() + RETRY_MS[0]) } });
    }
  }
  return finish(s, files, failures);
}

async function finish(s: FullSchedule, files: { runId: string; format: ReportFormat; buffer: Buffer }[], failures: string[]) {
  let to: string[] | null = null;
  try {
    to = await deliver(s, files);
  } catch (e) {
    failures.push(e instanceof Error ? e.message : String(e));
    await db.reportRun.updateMany({ where: { id: { in: files.map((f) => f.runId) } }, data: { error: (e instanceof Error ? e.message : String(e)).slice(0, 500) } });
  }
  const subject = { type: "ReportSchedule", id: s.id, label: s.report.title };
  if (to) {
    await logActivity(
      { action: "schedule_sent", module: "reports", subject, description: msg("activity.reports.schedule_sent", { title: s.report.title, count: to.length }), changes: { emailedTo: { old: null, new: to } } },
      { actor: SYSTEM, meta: { ip: null, userAgent: null } },
    );
  }
  if (failures.length) {
    await logActivity(
      { action: "schedule_failed", module: "reports", subject, description: msg("activity.reports.schedule_failed", { title: s.report.title, error: failures[0].slice(0, 200) }) },
      { actor: SYSTEM, meta: { ip: null, userAgent: null } },
    );
    // Tell the owner once nothing is left to retry.
    const retrying = await db.reportRun.count({ where: { scheduleId: s.id, status: "FAILED", nextAttemptAt: { not: null } } });
    if (!retrying) {
      const { notify } = await import("./notifications");
      await notify({
        type: "schedule_failed",
        userIds: [s.ownerId],
        title: msg("notifications.messages.schedule_failed.title", { title: s.report.title }),
        body: msg("notifications.messages.schedule_failed.body", { error: failures[0].slice(0, 200) }),
        link: "/reports?tab=schedules",
        dedupeKey: `schedule_failed:${s.id}:${new Date().toISOString().slice(0, 13)}`,
      });
    }
  }
  return { generated: files.length, failed: failures.length, emailedTo: to, emailConfigured: await mailConfigured() };
}

/** "Run now" from the Schedules tab. */
export async function runScheduleNow(user: CurrentUser, id: string) {
  await editable(user, id);
  return runSchedule(id);
}

/**
 * The cron job (every 5 minutes): runs due schedules exactly once even when
 * two cron calls overlap, retries failed runs, deletes expired files.
 */
export async function runReportCron(now = new Date()) {
  const stale = new Date(now.getTime() - STALE_LOCK_MS);
  const due = await db.reportSchedule.findMany({
    where: { isActive: true, nextRunAt: { lte: now }, OR: [{ lockedAt: null }, { lockedAt: { lt: stale } }] },
    select: { id: true, lockedAt: true },
  });
  let ran = 0;
  let stopped = 0;
  for (const d of due) {
    // Claim: only one caller can move lockedAt from what it read.
    const claim = await db.reportSchedule.updateMany({
      where: { id: d.id, isActive: true, nextRunAt: { lte: now }, lockedAt: d.lockedAt },
      data: { lockedAt: now },
    });
    if (claim.count === 0) continue;
    const s = await loadFull(d.id);
    const closed = s.report.survey.status === "CLOSED" || s.report.survey.status === "ARCHIVED";
    if ((s.endsAt && s.endsAt <= now) || (s.stopWhenClosed && closed)) {
      await db.reportSchedule.update({ where: { id: s.id }, data: { isActive: false, lockedAt: null } });
      stopped++;
      continue;
    }
    try {
      await runSchedule(s.id);
      ran++;
    } finally {
      await db.reportSchedule.update({ where: { id: s.id }, data: { lockedAt: null, nextRunAt: nextRunAt(s, now) } });
    }
  }

  // Retries: failed scheduled runs, at most 3 attempts in all.
  const retry = await db.reportRun.findMany({
    where: { status: "FAILED", scheduleId: { not: null }, attempts: { lt: 3 }, nextAttemptAt: { lte: now } },
    select: { id: true, nextAttemptAt: true, scheduleId: true, format: true, attempts: true },
  });
  let retried = 0;
  for (const r of retry) {
    const claim = await db.reportRun.updateMany({ where: { id: r.id, status: "FAILED", nextAttemptAt: r.nextAttemptAt }, data: { status: "PENDING", nextAttemptAt: null } });
    if (claim.count === 0) continue;
    retried++;
    const s = await loadFull(r.scheduleId!);
    try {
      const { file } = await executeRun(r.id, s.ownerId);
      await finish(s, [{ runId: r.id, format: r.format, buffer: file.buffer }], []);
    } catch (e) {
      const attempts = r.attempts + 1;
      await db.reportRun.update({ where: { id: r.id }, data: { nextAttemptAt: attempts < 3 ? new Date(now.getTime() + RETRY_MS[attempts - 1]) : null } });
      if (attempts >= 3) await finish(s, [], [e instanceof Error ? e.message : String(e)]);
    }
  }

  return { ran, stopped, retried, expired: await deleteExpiredFiles(now) };
}

/** Report files past Settings › report files kept for (days). */
export async function deleteExpiredFiles(now = new Date()) {
  const expired = await db.reportRun.findMany({ where: { expiresAt: { lte: now }, filePath: { not: null } }, select: { id: true, filePath: true } });
  for (const e of expired) {
    await storage().delete(e.filePath!).catch(() => undefined);
    await db.reportRun.update({ where: { id: e.id }, data: { filePath: null } });
  }
  return expired.length;
}
