import type { Prisma } from "@/generated/prisma/client";
import * as monitor from "../security/monitor";
import { requireStepUp } from "../security/step-up";
import { displayPhone, phoneHash } from "../security/crypto/field-crypto";
import type { ExportAnswer } from "@/lib/response-export";
import type { Paginated } from "@/lib/validation/common";
import type { ResponseFilter, ResponseListQuery, UpdateResponseData } from "@/lib/validation/response";
import { can, type CurrentUser } from "../authorize";
import { db } from "../db";
import { getSetting } from "../settings";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import { formatNumber } from "../quality/checks";
import { optionLabel, questionText, scaleRange, splitGridCell, stripFormatting, yesNoLabels, type QuestionDef, type SurveyDefinition } from "../survey-engine";
import { invalidateSurvey } from "../analytics/cache";
import { logActivity } from "./activity-log";
import { adjustCounts, isCounted } from "./quotas";
import { fileSummaries, readResponseFile } from "./response-files";
import { loadDefinition, surveyScopeWhere } from "./surveys";

/**
 * Reading and managing recorded responses (spec §8). Writing answers is
 * the recorder's job; this service lists, shows, edits notes/test flag,
 * soft-deletes and feeds the export.
 */

/* ------------------------------ filters ------------------------------ */

export function endOfDay(d: Date) {
  // A date without a time means "up to the end of that day".
  return d.getUTCHours() === 0 && d.getUTCMinutes() === 0 ? new Date(d.getTime() + 86_400_000) : d;
}

export function responseWhere(actor: CurrentUser, f: ResponseFilter): Prisma.ResponseWhereInput {
  const and: Prisma.ResponseWhereInput[] = [{ deletedAt: null }, { survey: surveyScopeWhere(actor) }];
  if (!f.includeTest) and.push({ isTest: false });
  if (f.surveyId) and.push({ surveyId: f.surveyId });
  if (f.status) and.push({ status: f.status });
  if (f.quality) and.push({ qualityStatus: f.quality });
  if (f.channel) and.push({ channel: f.channel });
  if (f.regionId) and.push({ regionId: f.regionId });
  if (f.shareLinkId) and.push({ shareLinkId: f.shareLinkId });
  if (f.agentId) and.push({ collectedById: f.agentId });
  if (f.assignmentId) and.push({ assignmentId: f.assignmentId });
  if (f.flag) and.push({ flags: { some: { code: f.flag } } });
  if (f.dateFrom) and.push({ startedAt: { gte: f.dateFrom } });
  if (f.dateTo) and.push({ startedAt: { lt: endOfDay(f.dateTo) } });
  if (f.search) {
    const number = /^r-?0*(\d+)$/i.exec(f.search) ?? /^0*(\d{1,6})$/.exec(f.search);
    const digits = f.search.replace(/\D/g, "");
    const or: Prisma.ResponseWhereInput[] = [];
    if (number) or.push({ number: Number(number[1]) });
    // Phone numbers are encrypted: a full number by its hash, or the last 4 digits.
    if (digits.length >= 7) or.push({ phoneHash: phoneHash(f.search) });
    else if (digits.length === 4) or.push({ phoneLast4: digits });
    and.push(or.length ? { OR: or } : { id: "__none__" });
  }
  return { AND: and };
}

/* ------------------------------ list ------------------------------ */

const listSelect = {
  id: true,
  number: true,
  status: true,
  qualityStatus: true,
  channel: true,
  language: true,
  customerType: true,
  phoneEnc: true,
  phoneLast4: true,
  isTest: true,
  startedAt: true,
  completedAt: true,
  durationSeconds: true,
  survey: { select: { id: true, code: true, title: true } },
  region: { select: { id: true, name: true } },
  shareLink: { select: { id: true, name: true } },
  collectedBy: { select: { id: true, name: true } },
} satisfies Prisma.ResponseSelect;

type ListRow = Prisma.ResponseGetPayload<{ select: typeof listSelect }>;

/** Full phone numbers only for people who could export them anyway. */
export async function showsPhone(actor: CurrentUser) {
  // Settings › Security › hide phone numbers from users without export (on by default).
  return can(actor, "responses.export") || !(await getSetting("security.hidePhones"));
}

/**
 * Quality flags per response, for the shown rows only. (A Prisma `_count`
 * in the list select makes MySQL count the whole table on every page.)
 */
export async function flagCounts(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await db.qualityFlag.groupBy({ by: ["responseId"], where: { responseId: { in: ids } }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.responseId, r._count._all]));
}

function toRow(r: ListRow, fullPhone: boolean, flags: number) {
  const { phoneEnc, phoneLast4, number, ...rest } = r;
  return {
    ...rest,
    number,
    ref: formatNumber(number),
    phone: displayPhone({ phoneEnc, phoneLast4 }, fullPhone),
    flags,
  };
}

export type ResponseRow = ReturnType<typeof toRow>;

export async function listResponses(actor: CurrentUser, q: ResponseListQuery): Promise<Paginated<ResponseRow>> {
  const where = responseWhere(actor, q);
  const [total, rows] = await Promise.all([
    db.response.count({ where }),
    db.response.findMany({
      where,
      select: listSelect,
      orderBy: [
        q.sort === "completedAt" || q.sort === "durationSeconds" ? { [q.sort]: { sort: q.dir, nulls: "last" } } : { [q.sort]: q.dir },
        { number: "desc" },
      ],
      skip: (q.page - 1) * q.perPage,
      take: q.perPage,
    }),
  ]);
  const [full, flags] = await Promise.all([showsPhone(actor), flagCounts(rows.map((r) => r.id))]);
  return {
    data: rows.map((r) => toRow(r, full, flags.get(r.id) ?? 0)),
    meta: { page: q.page, perPage: q.perPage, total, lastPage: Math.max(1, Math.ceil(total / q.perPage)) },
  };
}

/* ------------------------------ detail ------------------------------ */

async function findForUser(actor: CurrentUser, id: string) {
  const r = await db.response.findFirst({
    where: { id, deletedAt: null, survey: surveyScopeWhere(actor) },
    include: {
      survey: { select: { id: true, code: true, title: true, defaultLanguage: true } },
      region: { select: { id: true, name: true } },
      shareLink: { select: { id: true, name: true, source: true } },
      reviewedBy: { select: { id: true, name: true } },
      collectedBy: { select: { id: true, name: true } },
      assignment: { select: { id: true, areaName: true, areaLat: true, areaLng: true, areaRadiusM: true } },
      fieldDevice: { select: { id: true, name: true, appVersion: true } },
      answers: true,
      flags: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!r) throw new NotFoundError(msg("api.responseNotFound"));
  return r;
}

/** One answer as text, in the survey's default language. */
export function displayAnswer(def: SurveyDefinition, q: QuestionDef | undefined, a: ExportAnswer, language = def.defaultLanguage) {
  if (a.status !== "ANSWERED") return null;
  if (!q) return a.valueText ?? a.valueNumber ?? (a.valueOptions ?? []).join(", ");
  if (q.type === "YES_NO") {
    const yn = yesNoLabels(def, q, language);
    return a.valueOptions?.[0] === "yes" ? yn.yes : yn.no;
  }
  if (q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID") {
    const label = (list: typeof q.options, key: string) => {
      const o = list.find((x) => x.key === key);
      return o ? stripFormatting(optionLabel(def, o, language)) : key;
    };
    return (q.rows ?? [])
      .map((r) => {
        const cols = (a.valueOptions ?? []).map(splitGridCell).filter((c) => c.row === r.key).map((c) => label(q.options, c.column));
        return cols.length ? `${label(q.rows ?? [], r.key)}: ${cols.join(", ")}` : null;
      })
      .filter(Boolean)
      .join("; ");
  }
  if (q.type === "FILE_UPLOAD") return null; // listed as files with download links
  if (a.valueOptions?.length) {
    const labels = a.valueOptions.map((k) => {
      const o = q.options.find((x) => x.key === k);
      return o ? stripFormatting(optionLabel(def, o, language)) : k;
    });
    return labels.join(", ") + (a.valueText ? ` — ${a.valueText}` : "");
  }
  if (a.valueNumber !== null) return q.type === "NUMBER" ? a.valueNumber : `${a.valueNumber} / ${scaleRange(q).max}`;
  return a.valueText;
}

/** A file sent with one of this response's answers (same access as viewing the response). */
export async function getResponseFile(actor: CurrentUser, id: string, fileId: string) {
  const r = await findForUser(actor, id);
  return readResponseFile(r.id, fileId);
}

export async function getResponse(actor: CurrentUser, id: string) {
  const r = await findForUser(actor, id);
  const def = await loadDefinition(r.versionId);
  const version = await db.surveyVersion.findUnique({ where: { id: r.versionId }, select: { versionNo: true } });
  const byKey = new Map(r.answers.map((a) => [a.questionKey, a]));
  const fileIds = r.answers.filter((a) => a.questionType === "FILE_UPLOAD" && a.status === "ANSWERED").flatMap((a) => (a.valueOptions as string[] | null) ?? []);
  const files = await fileSummaries(fileIds);
  const path = r.path as string[];
  // Questions in survey order: everything shown, skipped or passed over.
  const answers = def.questions
    .filter((q) => byKey.has(q.key) || path.includes(q.key))
    .map((q, i) => {
      const a = byKey.get(q.key);
      const row: ExportAnswer = {
        status: a?.status ?? "SKIPPED",
        valueText: a?.valueText ?? null,
        valueNumber: a?.valueNumber ?? null,
        valueOptions: (a?.valueOptions as string[] | null) ?? null,
      };
      return {
        no: i + 1,
        key: q.key,
        type: q.type,
        text: stripFormatting(questionText(def, q, def.defaultLanguage).text),
        status: row.status,
        display: displayAnswer(def, q, row),
        files: q.type === "FILE_UPLOAD" ? (row.valueOptions ?? []).map((id) => files.get(id)).filter((f) => f !== undefined) : undefined,
        answeredAt: a?.answeredAt ?? null,
      };
    });

  const full = await showsPhone(actor);
  return {
    id: r.id,
    ref: formatNumber(r.number),
    survey: r.survey,
    versionNo: version?.versionNo ?? null,
    status: r.status,
    qualityStatus: r.qualityStatus,
    isTest: r.isTest,
    channel: r.channel,
    language: r.language,
    region: r.region,
    customerType: r.customerType,
    phone: displayPhone(r, full),
    shareLink: r.shareLink,
    deviceType: r.deviceType,
    browser: r.browser,
    startedAt: r.startedAt,
    lastActivityAt: r.lastActivityAt,
    completedAt: r.completedAt,
    durationSeconds: r.durationSeconds,
    notes: r.notes,
    reviewedBy: r.reviewedBy,
    reviewedAt: r.reviewedAt,
    rejectReason: r.rejectReason,
    flags: r.flags.map((f) => ({ code: f.code, reason: f.reason, createdAt: f.createdAt })),
    field:
      r.channel === "FIELD"
        ? {
            agent: r.collectedBy,
            assignment: r.assignment ? { id: r.assignment.id, areaName: r.assignment.areaName, area: r.assignment.areaLat != null && r.assignment.areaLng != null && r.assignment.areaRadiusM ? { lat: Number(r.assignment.areaLat), lng: Number(r.assignment.areaLng), radiusM: r.assignment.areaRadiusM } : null } : null,
            device: r.fieldDevice,
            gpsStart: r.gpsStartLat != null && r.gpsStartLng != null ? { lat: Number(r.gpsStartLat), lng: Number(r.gpsStartLng), accuracyM: r.gpsStartAccuracyM } : null,
            gpsEnd: r.gpsEndLat != null && r.gpsEndLng != null ? { lat: Number(r.gpsEndLat), lng: Number(r.gpsEndLng), accuracyM: r.gpsEndAccuracyM } : null,
            deviceStartedAt: r.deviceStartedAt,
            clockOffsetSec: r.clockOffsetSec,
            receivedAt: r.receivedAt,
            stopReason: r.stopReason,
          }
        : null,
    answers,
  };
}

export type ResponseDetail = Awaited<ReturnType<typeof getResponse>>;

/* ------------------------------ changes ------------------------------ */

function subjectOf(r: { id: string; number: number; survey: { code: string } }) {
  return { type: "Response", id: r.id, label: `${formatNumber(r.number)} (${r.survey.code})` };
}

export async function updateResponse(actor: CurrentUser, id: string, input: UpdateResponseData) {
  const r = await findForUser(actor, id);
  const notes = input.notes === undefined ? r.notes : input.notes;
  const isTest = input.isTest ?? r.isTest;
  if (notes === r.notes && isTest === r.isTest) return getResponse(actor, id);

  await db.$transaction(async (tx) => {
    await tx.response.update({ where: { id }, data: { notes, isTest } });
    const wasCounted = isCounted(r);
    const nowCounted = isCounted({ ...r, isTest });
    if (wasCounted !== nowCounted) await adjustCounts(tx, r, nowCounted ? 1 : -1);
    const ref = formatNumber(r.number);
    await logActivity(
      {
        action: isTest !== r.isTest ? (isTest ? "marked_test" : "unmarked_test") : "notes_updated",
        module: "responses",
        subject: subjectOf(r),
        description:
          isTest !== r.isTest
            ? msg(isTest ? "activity.responses.marked_test" : "activity.responses.unmarked_test", { ref })
            : msg("activity.responses.notes_updated", { ref }),
        changes: {
          ...(notes !== r.notes ? { notes: { old: r.notes, new: notes } } : {}),
          ...(isTest !== r.isTest ? { isTest: { old: r.isTest, new: isTest } } : {}),
        },
      },
      { tx, actor },
    );
  });
  invalidateSurvey(r.surveyId);
  return getResponse(actor, id);
}

/** Soft delete: the response disappears from lists and counts. */
export async function deleteResponse(actor: CurrentUser, id: string) {
  await requireStepUp(actor, "responses.delete");
  const r = await findForUser(actor, id);
  await db.$transaction(async (tx) => {
    const done = await tx.response.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), resumeToken: null } });
    if (done.count === 0) return;
    if (isCounted(r)) await adjustCounts(tx, r, -1);
    await logActivity(
      {
        action: "deleted",
        module: "responses",
        subject: subjectOf(r),
        description: msg("activity.responses.deleted", { ref: formatNumber(r.number), code: r.survey.code }),
      },
      { tx, actor },
    );
  });
  invalidateSurvey(r.surveyId);
  await monitor.onResponsesDeleted(actor, 1);
}

/* ------------------------------ summary ------------------------------ */

/** Counts for the cards and the per-day chart (last `days` days, UTC+3). */
/**
 * The summary cards above the Responses list. Two SQL queries (one pass for
 * the status / quality / channel / duration counts, one for completions per
 * day) instead of five Prisma group-bys that each read the whole table.
 * `responseSql` is the SQL twin of `responseWhere` (a test keeps them equal).
 */
export async function responseSummary(actor: CurrentUser, f: ResponseFilter, days = 30) {
  const { responseSql } = await import("./response-report");
  const where = responseSql(actor, { ...f, status: undefined, quality: undefined });
  // Completed per day in Somaliland time.
  const since = new Date(Date.now() - (days - 1) * 86_400_000);
  since.setUTCHours(-3, 0, 0, 0);
  const [groups, dayRows] = await Promise.all([
    db.$queryRaw<{ status: string; quality: string; channel: string; n: bigint | number; dsum: number | null; dn: bigint | number }[]>`
      SELECT r.status AS status, r.qualityStatus AS quality, r.channel AS channel, COUNT(*) AS n,
             SUM(r.durationSeconds) AS dsum, COUNT(r.durationSeconds) AS dn
      FROM responses r WHERE ${where} GROUP BY r.status, r.qualityStatus, r.channel`,
    db.$queryRaw<{ d: Date | string; n: bigint | number }[]>`
      SELECT DATE(DATE_ADD(r.completedAt, INTERVAL 3 HOUR)) AS d, COUNT(*) AS n
      FROM responses r WHERE ${where} AND r.status = 'COMPLETED' AND r.completedAt >= ${since} GROUP BY d`,
  ]);

  const status: Record<string, number> = {};
  const quality: Record<string, number> = {};
  const channels = new Map<string, number>();
  let durationSum = 0;
  let durationCount = 0;
  for (const g of groups) {
    const n = Number(g.n);
    status[g.status] = (status[g.status] ?? 0) + n;
    if (g.status !== "COMPLETED") continue;
    quality[g.quality] = (quality[g.quality] ?? 0) + n;
    channels.set(g.channel, (channels.get(g.channel) ?? 0) + n);
    durationSum += Number(g.dsum ?? 0);
    durationCount += Number(g.dn);
  }
  const started = Object.values(status).reduce((a, b) => a + b, 0);
  const completed = status.COMPLETED ?? 0;

  const perDay = new Map<string, number>();
  for (let i = 0; i < days; i++) perDay.set(new Date(since.getTime() + 3 * 3_600_000 + i * 86_400_000).toISOString().slice(0, 10), 0);
  for (const r of dayRows) {
    const day = r.d instanceof Date ? r.d.toISOString().slice(0, 10) : String(r.d).slice(0, 10);
    if (perDay.has(day)) perDay.set(day, perDay.get(day)! + Number(r.n));
  }

  return {
    started,
    completed,
    inProgress: status.IN_PROGRESS ?? 0,
    abandoned: status.ABANDONED ?? 0,
    screenedOut: status.SCREENED_OUT ?? 0,
    flagged: quality.FLAGGED ?? 0,
    rejected: quality.REJECTED ?? 0,
    completionRate: started ? Math.round((completed / started) * 1000) / 10 : 0,
    avgDurationSeconds: durationCount ? Math.round(durationSum / durationCount) : null,
    byChannel: [...channels].map(([channel, count]) => ({ channel, count })),
    perDay: [...perDay].map(([day, count]) => ({ day, count })),
  };
}

export type ResponseSummary = Awaited<ReturnType<typeof responseSummary>>;

/* ------------------------------ export ------------------------------ */

export async function countResponses(actor: CurrentUser, f: ResponseFilter) {
  return db.response.count({ where: responseWhere(actor, f) });
}

/** Batches of responses with their answers, oldest first (for the export). */
export async function* iterateResponses(actor: CurrentUser, f: ResponseFilter, batchSize = 500) {
  const where = responseWhere(actor, f);
  let cursor: number | undefined;
  for (;;) {
    const rows = await db.response.findMany({
      where: cursor ? { AND: [where, { number: { gt: cursor } }] } : where,
      orderBy: { number: "asc" },
      take: batchSize,
      include: {
        region: { select: { name: true } },
        shareLink: { select: { name: true } },
        version: { select: { versionNo: true } },
        answers: { select: { questionKey: true, status: true, valueText: true, valueNumber: true, valueOptions: true } },
        flags: { select: { code: true } },
      },
    });
    if (rows.length === 0) return;
    yield rows;
    cursor = rows[rows.length - 1].number;
    if (rows.length < batchSize) return;
  }
}

/* ------------------------------ page helpers ------------------------------ */

/** Surveys the user can see that have (or had) responses, for filters. */
export async function surveyOptions(actor: CurrentUser) {
  const rows = await db.survey.findMany({
    where: { AND: [surveyScopeWhere(actor), { wasEverPublished: true }] },
    select: { id: true, code: true, title: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((s) => ({ id: s.id, name: `${s.code} ${s.title}` }));
}

/** Field agents who collected responses the user can see (for the Agent filter). */
export function fieldAgentOptions(actor: CurrentUser, surveyId?: string) {
  return db.user.findMany({
    where: { responsesCollected: { some: { deletedAt: null, survey: surveyScopeWhere(actor), ...(surveyId ? { surveyId } : {}) } } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}
