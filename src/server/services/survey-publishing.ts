import type { SurveyStatus } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, HttpError, ValidationError } from "../errors";
import { msg } from "../messages";
import { validateSurvey, type Issue, type ValidationResult } from "../survey-engine";
import { logActivity, type Actor } from "./activity-log";
import { draftOf, findSurveyForUser, getSurvey, loadDefinition, type SurveyWithDetail } from "./surveys";

export type StatusAction =
  | "unschedule"
  | "pause"
  | "resume"
  | "close"
  | "reopen"
  | "archive"
  | "restore";

/** Allowed manual changes (spec §3.2). Publishing is handled by publish(). */
const TRANSITIONS: Record<StatusAction, { from: SurveyStatus[] | "ANY_BUT_ARCHIVED"; to?: SurveyStatus }> = {
  unschedule: { from: ["SCHEDULED"], to: "DRAFT" },
  pause: { from: ["LIVE"], to: "PAUSED" },
  resume: { from: ["PAUSED"], to: "LIVE" },
  close: { from: ["LIVE", "PAUSED"], to: "CLOSED" },
  reopen: { from: ["CLOSED"], to: "LIVE" },
  archive: { from: "ANY_BUT_ARCHIVED", to: "ARCHIVED" },
  restore: { from: ["ARCHIVED"] },
};

const SYSTEM: Actor = { id: null, name: "System" };

function transitionError(status: SurveyStatus, action: StatusAction) {
  return new ConflictError(
    msg("api.surveyTransition", {
      status: msg(`surveys.statusLower.${status}`),
      action: msg(`surveys.actionPast.${action}`),
    }),
  );
}

/** Applies one status change from the table, or throws 409. */
export async function changeStatus(actor: CurrentUser, surveyId: string, action: StatusAction) {
  const survey = await findSurveyForUser(actor, surveyId);
  const rule = TRANSITIONS[action];
  const allowed =
    rule.from === "ANY_BUT_ARCHIVED" ? survey.status !== "ARCHIVED" : rule.from.includes(survey.status);
  if (!allowed) throw transitionError(survey.status, action);

  if (action === "reopen" && survey.endAt && survey.endAt <= new Date()) {
    throw new ConflictError(msg("api.surveyReopenEnded"));
  }

  const to: SurveyStatus = action === "restore" ? (survey.statusBeforeArchive ?? "DRAFT") : rule.to!;

  await db.$transaction(async (tx) => {
    // The status condition makes concurrent changes safe.
    const updated = await tx.survey.updateMany({
      where: { id: surveyId, status: survey.status },
      data: {
        status: to,
        updatedById: actor.id,
        ...(action === "archive" ? { statusBeforeArchive: survey.status } : {}),
        ...(action === "restore" ? { statusBeforeArchive: null } : {}),
      },
    });
    if (updated.count === 0) throw transitionError(survey.status, action);
    await logActivity(
      {
        action: action === "unschedule" ? "unscheduled" : `${actionPast(action)}`,
        module: "surveys",
        subject: { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` },
        description: msg(`activity.surveys.${action}`, { code: survey.code }),
        changes: { status: { old: survey.status, new: to } },
      },
      { tx, actor },
    );
  });
  return getSurvey(actor, surveyId);
}

function actionPast(action: StatusAction) {
  return {
    unschedule: "unscheduled",
    pause: "paused",
    resume: "resumed",
    close: "closed",
    reopen: "reopened",
    archive: "archived",
    restore: "restored",
  }[action];
}

/* ------------------------------ validation ------------------------------ */

function settingsOf(survey: SurveyWithDetail) {
  return {
    channels: survey.channels.map((c) => c.channel),
    startAt: survey.startAt,
    endAt: survey.endAt,
    regionTarget: survey.regionTarget,
    regionIds: survey.regions.map((r) => r.regionId),
    quotas: survey.quotas.map((q) => ({ regionId: q.regionId, target: q.target })),
    responseLimit: survey.responseLimit,
  };
}

/** English message for each issue (the UI translates `code` itself). */
export function withMessages(result: ValidationResult) {
  const add = (i: Issue) => ({
    ...i,
    message: msg(`surveys.issues.${i.code}`, { ...(i.params ?? {}), language: i.language ?? "" }),
  });
  return { errors: result.errors.map(add), warnings: result.warnings.map(add) };
}

/** Validates the draft (or the current version) with the survey's settings. */
export async function validateForPublish(actor: CurrentUser, surveyId: string) {
  const survey = await findSurveyForUser(actor, surveyId);
  const versionId = draftOf(survey)?.id ?? survey.currentVersionId;
  if (!versionId) return withMessages({ errors: [], warnings: [] });
  const def = await loadDefinition(versionId);
  return withMessages(
    validateSurvey(def, { ...settingsOf(survey), skipPastEndCheck: false }),
  );
}

/* ------------------------------ publish ------------------------------ */

export async function publishSurvey(actor: CurrentUser, surveyId: string, changeNote?: string | null) {
  const survey = await findSurveyForUser(actor, surveyId);
  if (survey.status === "ARCHIVED") throw new ConflictError(msg("api.surveyArchivedReadOnly"));
  // Phase 7 §4.4 (optional): someone other than the last editor publishes.
  const { assertSecondPersonPublishes } = await import("../security/duties");
  await assertSecondPersonPublishes(actor, survey);
  const draft = draftOf(survey);
  const isNewVersion = Boolean(draft && survey.currentVersionId);

  if (!draft && !(survey.status === "DRAFT" && survey.currentVersionId)) {
    // Nothing new to publish.
    throw new ConflictError(msg("api.nothingToPublish"));
  }
  if (isNewVersion && !changeNote?.trim()) {
    throw new ValidationError({ changeNote: [msg("api.changeNoteRequired")] });
  }

  const versionId = draft?.id ?? survey.currentVersionId!;
  const def = await loadDefinition(versionId);
  const result = withMessages(validateSurvey(def, settingsOf(survey)));
  if (result.errors.length) {
    throw new HttpError(422, msg("api.surveyHasErrors", { count: result.errors.length }), undefined, {
      issues: result,
    });
  }

  const now = new Date();
  // First publish (or re-publish after unscheduling) sets the status from the
  // start date; a new version of a running survey keeps the status it has.
  const firstPublish = survey.status === "DRAFT";
  const nextStatus: SurveyStatus = firstPublish
    ? survey.startAt && survey.startAt > now
      ? "SCHEDULED"
      : "LIVE"
    : survey.status;

  const versionNo = await db.$transaction(async (tx) => {
    let no = survey.currentVersion?.versionNo ?? 1;
    if (draft) {
      if (survey.currentVersionId) {
        await tx.surveyVersion.update({ where: { id: survey.currentVersionId }, data: { status: "SUPERSEDED" } });
      }
      const published = await tx.surveyVersion.updateMany({
        where: { id: draft.id, status: "DRAFT" },
        data: {
          status: "PUBLISHED",
          publishedAt: now,
          publishedById: actor.id,
          changeNote: changeNote?.trim() || null,
        },
      });
      if (published.count === 0) throw new ConflictError(msg("api.draftConflict"));
      no = draft.versionNo;
    }
    const updated = await tx.survey.updateMany({
      where: { id: surveyId, status: survey.status },
      data: {
        status: nextStatus,
        currentVersionId: versionId,
        wasEverPublished: true,
        updatedById: actor.id,
      },
    });
    if (updated.count === 0) throw new ConflictError(msg("api.draftConflict"));

    const subject = { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` };
    await logActivity(
      {
        action: "published",
        module: "surveys",
        subject,
        description: changeNote?.trim()
          ? msg("activity.surveys.published_note", { code: survey.code, version: no, note: changeNote.trim() })
          : msg("activity.surveys.published", { code: survey.code, version: no }),
        changes: { status: { old: survey.status, new: nextStatus }, version: { old: survey.currentVersion?.versionNo ?? null, new: no } },
      },
      { tx, actor },
    );
    if (firstPublish && nextStatus === "SCHEDULED") {
      await logActivity(
        {
          action: "scheduled",
          module: "surveys",
          subject,
          description: msg("activity.surveys.scheduled", { code: survey.code, start: formatUtc3(survey.startAt!) }),
        },
        { tx, actor },
      );
    }
    return no;
  });

  // Every published survey has at least one link to share.
  const { ensureDefaultLink } = await import("./share-links");
  await ensureDefaultLink(surveyId, actor.id);

  return { versionNo, status: nextStatus, warnings: result.warnings, survey: await getSurvey(actor, surveyId) };
}

/** "1 Dec 2026, 08:00" in Somaliland time (UTC+3). */
export function formatUtc3(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Mogadishu",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/* ------------------------------ scheduler ------------------------------ */

/**
 * Moves SCHEDULED surveys whose start has passed to LIVE, and LIVE/PAUSED
 * surveys whose end has passed to CLOSED. Each update is conditional on the
 * old status, so running it twice at once changes each survey only once.
 */
export async function runStatusCron(now = new Date()) {
  const toLive = await db.survey.findMany({
    where: { status: "SCHEDULED", startAt: { lte: now } },
    select: { id: true, code: true, title: true, endAt: true },
  });
  const toClose = await db.survey.findMany({
    where: { status: { in: ["LIVE", "PAUSED"] }, endAt: { lte: now } },
    select: { id: true, code: true, title: true, status: true },
  });

  let wentLive = 0;
  let closed = 0;
  for (const s of toLive) {
    const changed = await db.$transaction(async (tx) => {
      const r = await tx.survey.updateMany({ where: { id: s.id, status: "SCHEDULED" }, data: { status: "LIVE" } });
      if (r.count === 0) return false;
      await logActivity(
        {
          action: "went_live",
          module: "surveys",
          subject: { type: "Survey", id: s.id, label: `${s.code} ${s.title}` },
          description: msg("activity.surveys.went_live", { code: s.code }),
          changes: { status: { old: "SCHEDULED", new: "LIVE" } },
        },
        { tx, actor: SYSTEM, meta: { ip: null, userAgent: null } },
      );
      return true;
    });
    if (changed) wentLive++;
  }
  for (const s of toClose) {
    const changed = await db.$transaction(async (tx) => {
      const r = await tx.survey.updateMany({
        where: { id: s.id, status: s.status, endAt: { lte: now } },
        data: { status: "CLOSED" },
      });
      if (r.count === 0) return false;
      await logActivity(
        {
          action: "closed",
          module: "surveys",
          subject: { type: "Survey", id: s.id, label: `${s.code} ${s.title}` },
          description: msg("activity.surveys.closed_end_date", { code: s.code }),
          changes: { status: { old: s.status, new: "CLOSED" } },
        },
        { tx, actor: SYSTEM, meta: { ip: null, userAgent: null } },
      );
      return true;
    });
    if (changed) closed++;
  }
  const abandoned = await markAbandoned(now);
  // A survey scheduled with a start and end both in the past goes live, then closes next run.
  return { wentLive, closed, abandoned };
}

/** Closes a LIVE/PAUSED survey when its response limit is reached (System). */
export async function closeSurveyAutomatically(surveyId: string, limit: number) {
  const survey = await db.survey.findUnique({ where: { id: surveyId }, select: { code: true, title: true, status: true, createdById: true } });
  if (!survey || (survey.status !== "LIVE" && survey.status !== "PAUSED")) return false;
  const closed = await db.$transaction(async (tx) => {
    const r = await tx.survey.updateMany({ where: { id: surveyId, status: survey.status }, data: { status: "CLOSED" } });
    if (r.count === 0) return false;
    await logActivity(
      {
        action: "closed",
        module: "surveys",
        subject: { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` },
        description: msg("activity.surveys.closed_limit", { code: survey.code, limit: limit.toLocaleString("en") }),
        changes: { status: { old: survey.status, new: "CLOSED" } },
      },
      { tx, actor: SYSTEM, meta: { ip: null, userAgent: null } },
    );
    return true;
  });
  if (closed) {
    const { notify } = await import("./notifications");
    await notify({
      type: "survey_target_reached",
      userIds: [survey.createdById],
      title: msg("notifications.messages.survey_target_reached.title", { code: survey.code }),
      body: msg("notifications.messages.survey_target_reached.body", { title: survey.title, limit: limit.toLocaleString("en") }),
      link: `/surveys/${surveyId}/results`,
      dedupeKey: `survey_target_reached:${surveyId}`,
    });
  }
  return closed;
}

/** A region quota just became full: tell the survey's creator (once per survey and region). */
export async function notifyQuotaFull(surveyId: string, regionId: string | null) {
  if (!regionId) return;
  const q = await db.surveyQuota.findUnique({
    where: { surveyId_regionId: { surveyId, regionId } },
    select: { target: true, achieved: true, region: { select: { name: true } }, survey: { select: { code: true, title: true, createdById: true } } },
  });
  if (!q || q.target <= 0 || q.achieved < q.target) return;
  const { notify } = await import("./notifications");
  await notify({
    type: "quota_full",
    userIds: [q.survey.createdById],
    title: msg("notifications.messages.quota_full.title", { code: q.survey.code, region: q.region.name }),
    body: msg("notifications.messages.quota_full.body", { title: q.survey.title, region: q.region.name, target: q.target.toLocaleString("en") }),
    link: `/surveys/${surveyId}/responses`,
    dedupeKey: `quota_full:${surveyId}:${regionId}`,
  });
}

/**
 * IN_PROGRESS responses with no activity for the survey's abandonAfterHours
 * become ABANDONED. The respondent can still resume and finish them.
 */
export async function markAbandoned(now = new Date()) {
  const surveys = await db.survey.findMany({
    where: { responses: { some: { status: "IN_PROGRESS" } } },
    select: { id: true, abandonAfterHours: true },
  });
  let count = 0;
  for (const s of surveys) {
    const cutoff = new Date(now.getTime() - s.abandonAfterHours * 3_600_000);
    const r = await db.response.updateMany({
      where: { surveyId: s.id, status: "IN_PROGRESS", lastActivityAt: { lt: cutoff } },
      data: { status: "ABANDONED" },
    });
    count += r.count;
  }
  return count;
}
