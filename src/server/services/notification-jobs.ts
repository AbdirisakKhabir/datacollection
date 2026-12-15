import { db } from "../db";
import { msg } from "../messages";
import { getSetting } from "../settings";
import { notify, usersWith } from "./notifications";

/**
 * Time-based notifications (spec Phase 6 §6.2), checked every hour by
 * POST /api/cron/notifications. Each one has a dedupeKey, so running the
 * job twice (or every hour) sends it only once.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Somaliland time (UTC+3) for "today" and the 08:00 summary. */
const local = (d: Date) => new Date(d.getTime() + 3 * HOUR);
const localDay = (d: Date) => local(d).toISOString().slice(0, 10);

/** Regions a survey targets (null = all). */
const surveyRegions = (s: { regionTarget: string; regions: { regionId: string }[] }) => (s.regionTarget === "SELECTED" ? s.regions.map((r) => r.regionId) : null);

export async function surveyStarting(now = new Date()) {
  const surveys = await db.survey.findMany({
    where: { status: "SCHEDULED", startAt: { gt: now, lte: new Date(now.getTime() + DAY) } },
    select: { id: true, code: true, title: true, startAt: true, createdById: true, regionTarget: true, regions: { select: { regionId: true } } },
  });
  let sent = 0;
  for (const s of surveys) {
    const publishers = await usersWith("surveys.publish", surveyRegions(s));
    const ids = [...new Set([s.createdById, ...publishers.map((u) => u.id)])];
    sent += await notify({
      type: "survey_starting",
      userIds: ids,
      title: msg("notifications.messages.survey_starting.title", { code: s.code }),
      body: msg("notifications.messages.survey_starting.body", { title: s.title, at: s.startAt!.toISOString().slice(0, 16).replace("T", " ") }),
      link: `/surveys/${s.id}`,
      dedupeKey: `survey_starting:${s.id}:${s.startAt!.toISOString()}`,
    });
  }
  return sent;
}

/** A live survey ends within 24 hours and is below 80% of its target (response limit, or the sum of its quotas). */
export async function surveyEnding(now = new Date()) {
  const surveys = await db.survey.findMany({
    where: { status: "LIVE", endAt: { gt: now, lte: new Date(now.getTime() + DAY) } },
    select: { id: true, code: true, title: true, endAt: true, createdById: true, completedCount: true, responseLimit: true, quotas: { select: { target: true } } },
  });
  let sent = 0;
  for (const s of surveys) {
    const target = s.responseLimit ?? s.quotas.reduce((a, q) => a + q.target, 0);
    if (!target || s.completedCount >= 0.8 * target) continue;
    sent += await notify({
      type: "survey_ending",
      userIds: [s.createdById],
      title: msg("notifications.messages.survey_ending.title", { code: s.code }),
      body: msg("notifications.messages.survey_ending.body", { title: s.title, done: s.completedCount.toLocaleString("en"), target: target.toLocaleString("en"), pct: Math.round((s.completedCount / target) * 100) }),
      link: `/surveys/${s.id}/results`,
      dedupeKey: `survey_ending:${s.id}:${s.endAt!.toISOString()}`,
    });
  }
  return sent;
}

/** Daily at 08:00: reviewers with 10 or more flagged responses waiting in their regions. */
export async function reviewWaiting(now = new Date(), force = false) {
  if (!force && local(now).getUTCHours() !== 8) return 0;
  const reviewers = await db.user.findMany({
    where: { deletedAt: null, status: "ACTIVE", role: { OR: [{ isLocked: true }, { permissions: { some: { permission: { name: "data_quality.approve" } } } }] } },
    select: { id: true, regionScope: true, regions: { select: { regionId: true } } },
  });
  let sent = 0;
  for (const u of reviewers) {
    const regionIds = u.regions.map((r) => r.regionId);
    const waiting = await db.response.count({
      where: {
        qualityStatus: "FLAGGED",
        deletedAt: null,
        isTest: false,
        ...(u.regionScope === "SELECTED" ? { regionId: { in: regionIds } } : {}),
      },
    });
    if (waiting < 10) continue;
    sent += await notify({
      type: "review_waiting",
      userIds: [u.id],
      title: msg("notifications.messages.review_waiting.title", { count: waiting.toLocaleString("en") }),
      body: msg("notifications.messages.review_waiting.body"),
      link: "/data-quality",
      dedupeKey: `review_waiting:${localDay(now)}`,
    });
  }
  return sent;
}

/** An agent with an active assignment hasn't synced for the set number of days. */
export async function agentNotSynced(now = new Date()) {
  const days = await getSetting("field.notSyncedWarnDays");
  const cutoff = new Date(now.getTime() - days * DAY);
  const today = new Date(`${localDay(now)}T00:00:00Z`);
  const assignments = await db.fieldAssignment.findMany({
    where: { status: { in: ["NOT_STARTED", "IN_PROGRESS"] }, startDate: { lte: today }, endDate: { gte: today } },
    select: { agentId: true, regionId: true, createdAt: true, agent: { select: { name: true, fieldDevices: { select: { lastSyncAt: true } } } } },
  });
  const byAgent = new Map<string, { name: string; regionIds: Set<string>; lastSync: Date | null; since: Date }>();
  for (const a of assignments) {
    const last = a.agent.fieldDevices.map((d) => d.lastSyncAt).filter((d): d is Date => Boolean(d)).sort((x, y) => y.getTime() - x.getTime())[0] ?? null;
    const e = byAgent.get(a.agentId) ?? { name: a.agent.name, regionIds: new Set<string>(), lastSync: last, since: a.createdAt };
    e.regionIds.add(a.regionId);
    if (a.createdAt < e.since) e.since = a.createdAt;
    byAgent.set(a.agentId, e);
  }
  let sent = 0;
  for (const [agentId, e] of byAgent) {
    // Never synced: count from when the work was given.
    const reference = e.lastSync ?? e.since;
    if (reference > cutoff) continue;
    const waitedDays = Math.floor((now.getTime() - reference.getTime()) / DAY);
    sent += await notify({
      type: "agent_not_synced",
      permission: "field_assignments.update",
      regionIds: [...e.regionIds],
      title: msg("notifications.messages.agent_not_synced.title", { agent: e.name }),
      body: msg(e.lastSync ? "notifications.messages.agent_not_synced.body" : "notifications.messages.agent_not_synced.never", { agent: e.name, days: waitedDays }),
      link: "/field-assignments/agents",
      dedupeKey: `agent_not_synced:${agentId}:${localDay(now)}`,
    });
  }
  return sent;
}

/** The end date has passed and the target isn't reached. */
export async function assignmentOverdue(now = new Date()) {
  const today = new Date(`${localDay(now)}T00:00:00Z`);
  const rows = await db.fieldAssignment.findMany({
    where: { status: { in: ["NOT_STARTED", "IN_PROGRESS"] }, endDate: { lt: today } },
    select: { id: true, areaName: true, target: true, completedCount: true, createdById: true, agent: { select: { name: true } } },
  });
  let sent = 0;
  for (const a of rows) {
    if (a.completedCount >= a.target) continue;
    sent += await notify({
      type: "assignment_overdue",
      userIds: [a.createdById],
      title: msg("notifications.messages.assignment_overdue.title", { agent: a.agent.name, area: a.areaName }),
      body: msg("notifications.messages.assignment_overdue.body", { done: a.completedCount, target: a.target }),
      link: `/field-assignments/${a.id}`,
      dedupeKey: `assignment_overdue:${a.id}`,
    });
  }
  return sent;
}

export async function runNotificationJobs(now = new Date()) {
  return {
    surveyStarting: await surveyStarting(now),
    surveyEnding: await surveyEnding(now),
    reviewWaiting: await reviewWaiting(now),
    agentNotSynced: await agentNotSynced(now),
    assignmentOverdue: await assignmentOverdue(now),
  };
}
