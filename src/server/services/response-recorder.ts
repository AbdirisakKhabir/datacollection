import { phonePattern, publicTexts } from "@/server/public-texts";
import { phoneColumns, phoneHash } from "../security/crypto/field-crypto";
import { customAlphabet } from "nanoid";
import type { Prisma, ResponseChannel } from "@/generated/prisma/client";
import { publicMessages, pt } from "@/lib/public-messages";
import { db, type Tx } from "../db";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import {
  checkAnswer,
  firstKey,
  nextQuestion,
  pageCount,
  pageIndexes,
  pickedOther,
  walkPage,
  type AnswerValue,
  type Answers,
  type QuestionDef,
  type RespondentContext,
  type SurveyDefinition,
} from "../survey-engine";
import { adjustCounts } from "./quotas";
import { attachFieldFiles, ownFileIds } from "./response-files";
import { selectionRows } from "../analytics/selections";

export { selectionRows };
import { closeSurveyAutomatically, notifyQuotaFull } from "./survey-publishing";
import { loadDefinition } from "./surveys";
import { runQualityChecks } from "../quality/run-checks";

/**
 * The one place answers are saved (spec §7). The public web page uses the
 * page-based functions; SMS/USSD/field channels will call the same service.
 */

/** Answer ids are set here so their selections can be written in the same batch. */
const makeRowId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 25);

const makeResumeToken = customAlphabet("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 24);

export type BlockReason =
  | "not_live"
  | "scheduled"
  | "paused"
  | "ended"
  | "invalid_link"
  | "link_inactive"
  | "quota_full"
  | "limit_reached"
  | "already_completed";

export class BlockedError extends ConflictError {
  constructor(public reason: BlockReason, message: string) {
    super(message);
  }
}

/** One web page of questions, ready for the public page. */
export interface PageStep {
  type: "page";
  responseId: string;
  startKey: string;
  page: number;
  pageCount: number;
  language: string;
  /** Page questions in full (only the response's language), other questions as stubs. */
  definition: SurveyDefinition;
  /** This respondent's own earlier answers (display conditions may use them). */
  priorAnswers: Answers;
  /** Answers already given on this page (after Back). */
  previous: Record<string, AnswerValue>;
  previousOther: Record<string, string>;
  respondent: { region?: string; customerType?: "prepaid" | "postpaid" };
  canGoBack: boolean;
  isTest: boolean;
}

export type Step =
  | PageStep
  | { type: "end"; responseId: string; thankYou: string }
  | { type: "blocked"; reason: BlockReason; message: string };

/* ------------------------------ loading ------------------------------ */

const responseInclude = {
  region: { select: { id: true, code: true } },
  answers: true,
  survey: {
    select: {
      id: true,
      code: true,
      status: true,
      showBackButton: true,
      responseLimit: true,
      allowMultipleAnswers: true,
      minCompletionSeconds: true,
    },
  },
} satisfies Prisma.ResponseInclude;

type LoadedResponse = Prisma.ResponseGetPayload<{ include: typeof responseInclude }>;

async function loadResponse(responseId: string, client: Tx | typeof db = db): Promise<LoadedResponse> {
  const r = await client.response.findFirst({ where: { id: responseId, deletedAt: null }, include: responseInclude });
  if (!r) throw new NotFoundError((await publicTexts()).invalidLink);
  return r;
}

/** Answer rows → the engine's answers. */
export function toEngineAnswers(rows: LoadedResponse["answers"]): Answers {
  const out: Answers = {};
  for (const a of rows) {
    if (a.status === "SKIPPED") out[a.questionKey] = { status: "skipped" };
    else if (a.status === "NOT_SHOWN") out[a.questionKey] = { status: "not_shown" };
    else out[a.questionKey] = answerValueOf(a.questionType, a);
  }
  return out;
}

export function answerValueOf(
  type: string,
  a: { valueText: string | null; valueNumber: number | null; valueOptions: Prisma.JsonValue | null },
): AnswerValue {
  const options = (a.valueOptions as string[] | null) ?? [];
  switch (type) {
    case "MULTIPLE_CHOICE":
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
    case "FILE_UPLOAD":
      return options;
    case "SINGLE_CHOICE":
    case "DROPDOWN":
    case "YES_NO":
      return options[0] ?? "";
    case "NUMBER":
    case "RATING":
    case "NPS":
    case "LINEAR_SCALE":
      return a.valueNumber ?? 0;
    default:
      return a.valueText ?? "";
  }
}

function answerData(q: QuestionDef, value: AnswerValue | null, other: string | undefined) {
  if (value === null) return { status: "SKIPPED" as const, valueText: null, valueNumber: null, valueOptions: undefined };
  const base = { status: "ANSWERED" as const, valueText: null as string | null, valueNumber: null as number | null, valueOptions: undefined as Prisma.InputJsonValue | undefined };
  if (typeof value === "number") return { ...base, valueNumber: value };
  if (Array.isArray(value)) return { ...base, valueOptions: value, valueText: pickedOther(q, value) ? (other?.trim() || null) : null };
  if (q.type === "SINGLE_CHOICE" || q.type === "DROPDOWN" || q.type === "YES_NO") {
    return { ...base, valueOptions: [value], valueText: pickedOther(q, value) ? (other?.trim() || null) : null };
  }
  return { ...base, valueText: value };
}


function respondentOf(r: LoadedResponse): RespondentContext {
  return {
    language: r.language,
    channel: r.channel as RespondentContext["channel"],
    region: r.region?.code,
    customerType: (r.customerType as "prepaid" | "postpaid" | null) ?? undefined,
  };
}

/** Where the respondent is now: the start of the next page, or null at the end. */
function currentKey(def: SurveyDefinition, answers: Answers, resp: RespondentContext, path: string[]): string | null {
  if (path.length === 0) return firstKey(def, resp);
  const next = nextQuestion(def, answers, resp, path[path.length - 1]);
  return next.type === "question" ? next.key : null;
}

function pickLanguage<T>(record: Record<string, T>, languages: string[]): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([l]) => languages.includes(l)));
}

/** Page questions in full; others as stubs so logic targets still exist. */
function slimDefinition(def: SurveyDefinition, pageKeys: Set<string>, language: string): SurveyDefinition {
  const langs = [language, def.defaultLanguage];
  return {
    versionId: def.versionId,
    style: def.style ?? null,
    defaultLanguage: def.defaultLanguage,
    languages: [...new Set(langs)],
    texts: pickLanguage(def.texts, langs),
    questions: def.questions.map((q) =>
      pageKeys.has(q.key)
        ? { ...q, texts: pickLanguage(q.texts, langs), options: q.options.map((o) => ({ ...o, labels: pickLanguage(o.labels, langs) })) }
        : { key: q.key, type: q.type, isRequired: q.isRequired, newPage: q.newPage, allowOther: false, displayConditions: q.displayConditions ?? null, texts: {}, options: [], rules: [] },
    ),
  };
}

function pageStep(r: LoadedResponse, def: SurveyDefinition, answers: Answers, startKey: string): PageStep {
  const pages = pageIndexes(def);
  const page = pages.get(startKey)!;
  const pageKeys = new Set(def.questions.filter((q) => pages.get(q.key) === page).map((q) => q.key));
  const previous: Record<string, AnswerValue> = {};
  const previousOther: Record<string, string> = {};
  for (const a of r.answers) {
    if (!pageKeys.has(a.questionKey) || a.status !== "ANSWERED") continue;
    previous[a.questionKey] = answerValueOf(a.questionType, a);
    if (a.valueText && (a.questionType === "SINGLE_CHOICE" || a.questionType === "MULTIPLE_CHOICE")) previousOther[a.questionKey] = a.valueText;
  }
  const prior: Answers = Object.fromEntries(Object.entries(answers).filter(([k]) => !pageKeys.has(k)));
  const path = r.path as string[];
  return {
    type: "page",
    responseId: r.id,
    startKey,
    page,
    pageCount: pageCount(def),
    language: r.language,
    definition: slimDefinition(def, pageKeys, r.language),
    priorAnswers: prior,
    previous,
    previousOther,
    respondent: { region: r.region?.code, customerType: (r.customerType as "prepaid" | "postpaid" | null) ?? undefined },
    canGoBack: r.survey.showBackButton && path.length > 0,
    isTest: r.isTest,
  };
}

function thankYou(def: SurveyDefinition, language: string) {
  return def.texts[language]?.thankYou || def.texts[def.defaultLanguage]?.thankYou || publicMessages().thankYou;
}

/** The step to show for a response right now. */
export async function currentStep(responseId: string): Promise<Step> {
  const r = await loadResponse(responseId);
  const m = (await publicTexts());
  if (r.status === "COMPLETED") return { type: "blocked", reason: "already_completed", message: m.alreadyCompleted };
  if (r.status === "SCREENED_OUT") return { type: "blocked", reason: "quota_full", message: m.quotaFull };
  const def = await loadDefinition(r.versionId);
  const answers = toEngineAnswers(r.answers);
  const key = currentKey(def, answers, respondentOf(r), r.path as string[]);
  if (!key) return { type: "end", responseId: r.id, thankYou: thankYou(def, r.language) };
  return pageStep(r, def, answers, key);
}

/* ------------------------------ start ------------------------------ */

export interface StartInput {
  surveyId: string;
  shareLinkId?: string | null;
  channel: ResponseChannel;
  respondent: { regionId?: string | null; customerType?: "prepaid" | "postpaid" | null; phone?: string | null };
  device?: { deviceId: string; deviceType?: string | null; browser?: string | null; ipHash?: string | null };
  isTest?: boolean;
}

/** Checks whether a survey (and link) accepts responses now; returns a block or null. */
export async function blockFor(
  survey: { status: string; startAt: Date | null },
  link: { isActive: boolean; expiresAt: Date | null } | null,
  isTest = false,
): Promise<{ reason: BlockReason; message: string } | null> {
  const m = (await publicTexts());
  if (survey.status === "DRAFT" && !isTest) return { reason: "invalid_link", message: m.invalidLink };
  if (survey.status === "SCHEDULED" && !isTest) {
    const date = survey.startAt
      ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Mogadishu", dateStyle: "long", timeStyle: "short" }).format(survey.startAt)
      : "";
    return { reason: "scheduled", message: pt(m, "scheduled", { date }) };
  }
  if (survey.status === "PAUSED" && !isTest) return { reason: "paused", message: m.paused };
  // Phase 7 §10.1 "Pause all public survey links".
  if (!isTest) {
    const { isOn } = await import("../security/emergency");
    if (await isOn("pause_public")) return { reason: "paused", message: m.paused };
  }
  if ((survey.status === "CLOSED" || survey.status === "ARCHIVED") && !isTest) return { reason: "ended", message: m.ended };
  if (link && (!link.isActive || (link.expiresAt && link.expiresAt <= new Date()))) {
    return { reason: "link_inactive", message: m.linkInactive };
  }
  return null;
}

export async function startResponse(input: StartInput): Promise<Step & { resumeToken?: string }> {
  const m = (await publicTexts());
  const survey = await db.survey.findUniqueOrThrow({
    where: { id: input.surveyId },
    include: { quotas: true, regions: true },
  });
  const link = input.shareLinkId ? await db.shareLink.findUnique({ where: { id: input.shareLinkId } }) : null;
  const block = await blockFor(survey, link, input.isTest);
  if (block) return { type: "blocked", ...block };
  if (!survey.currentVersionId) return { type: "blocked", reason: "invalid_link", message: m.invalidLink };

  // Respondent details (preset region from the link wins).
  const regionId = link?.presetRegionId ?? input.respondent.regionId ?? null;
  const errors: Record<string, string[]> = {};
  if (survey.askRegion === "REQUIRED" && !regionId) errors.regionId = [m.fieldRequired];
  if (regionId) {
    const allowed = survey.regionTarget === "ALL" || survey.regions.some((r) => r.regionId === regionId);
    if (!allowed || !(await db.region.findUnique({ where: { id: regionId } }))) errors.regionId = [m.fieldRequired];
  }
  if (survey.askCustomerType === "REQUIRED" && !input.respondent.customerType) errors.customerType = [m.fieldRequired];
  const phone = input.respondent.phone?.trim() || null;
  if (survey.askPhone === "REQUIRED" && !phone) errors.phone = [m.fieldRequired];
  if (phone && !(await phonePattern()).test(phone)) errors.phone = [m.phoneInvalid];
  if (Object.keys(errors).length) throw new ValidationError(errors);

  if (!input.isTest) {
    // One response per device / phone unless the survey allows more.
    if (!survey.allowMultipleAnswers) {
      const or: Prisma.ResponseWhereInput[] = [];
      if (input.device?.deviceId) or.push({ deviceId: input.device.deviceId });
      if (phone) or.push({ phoneHash: phoneHash(phone) });
      if (or.length) {
        const done = await db.response.findFirst({
          where: { surveyId: survey.id, status: "COMPLETED", isTest: false, deletedAt: null, qualityStatus: { not: "REJECTED" }, OR: or },
          select: { id: true },
        });
        if (done) return { type: "blocked", reason: "already_completed", message: m.alreadyCompleted };
      }
    }
    if (survey.responseLimit != null && survey.completedCount >= survey.responseLimit) {
      return { type: "blocked", reason: "limit_reached", message: m.limitReached };
    }
    const quota = regionId ? survey.quotas.find((q) => q.regionId === regionId) : undefined;
    if (quota && quota.achieved >= quota.target) return { type: "blocked", reason: "quota_full", message: m.quotaFull };
  }

  const resumeToken = makeResumeToken();
  const response = await db.$transaction(async (tx) => {
    const created = await tx.response.create({
      data: {
        surveyId: survey.id,
        versionId: survey.currentVersionId!,
        shareLinkId: link?.id ?? null,
        channel: input.channel,
        // One language per survey: the one its questions are written in.
        language: survey.defaultLanguage,
        isTest: Boolean(input.isTest),
        regionId,
        customerType: input.respondent.customerType ?? null,
        ...phoneColumns(phone),
        deviceId: input.device?.deviceId ?? null,
        deviceType: input.device?.deviceType ?? null,
        browser: input.device?.browser?.slice(0, 60) ?? null,
        ipHash: input.device?.ipHash ?? null,
        resumeToken,
        path: [],
      },
    });
    if (link && !input.isTest) await tx.shareLink.update({ where: { id: link.id }, data: { starts: { increment: 1 } } });
    return created;
  });

  return { ...(await currentStep(response.id)), resumeToken };
}

/* ------------------------------ pages ------------------------------ */

/**
 * Saves one page. `startKey` must be the page the engine expects now (409
 * otherwise), every visible question is validated (422 with a message per
 * question), and the next page or the end comes back.
 */
export async function submitPage(
  responseId: string,
  startKey: string,
  values: Record<string, unknown>,
  otherTexts: Record<string, string> = {},
): Promise<Step> {
  const r = await loadResponse(responseId);
  const m = (await publicTexts());
  if (r.status === "COMPLETED") return { type: "blocked", reason: "already_completed", message: m.alreadyCompleted };
  if (r.status === "SCREENED_OUT") return { type: "blocked", reason: "quota_full", message: m.quotaFull };

  const def = await loadDefinition(r.versionId);
  const resp = respondentOf(r);
  const prior = toEngineAnswers(r.answers);
  const path = r.path as string[];
  const expected = currentKey(def, prior, resp, path);
  if (expected !== startKey) throw new ConflictError(m.pageChanged);

  // Validate with the submitted values in place, so in-page logic applies.
  const qByKey = new Map(def.questions.map((q) => [q.key, q]));
  const working: Answers = { ...prior };
  const normalized: Record<string, AnswerValue | null> = {};
  for (const [key, raw] of Object.entries(values)) {
    const q = qByKey.get(key);
    if (!q) continue;
    const check = checkAnswer({ ...q, isRequired: false }, raw);
    if (check.ok && check.value !== null) working[key] = check.value;
  }
  const walk = walkPage(def, working, resp, startKey);
  const errors: Record<string, string[]> = {};
  for (const key of walk.visible) {
    const q = qByKey.get(key)!;
    const check = checkAnswer(q, values[key]);
    if (!check.ok) {
      errors[key] = [pt(m, `errors.${check.error}`, check.params ?? {})];
      continue;
    }
    normalized[key] = check.value;
    if (q.type === "FILE_UPLOAD" && Array.isArray(check.value)) {
      // Never trust file ids from the browser: only this response's uploads for this question.
      const sent = check.value as string[];
      const ids = await ownFileIds(db, responseId, key, sent);
      // An id that isn't this response's upload (another respondent's, or expired): ask to add the file again.
      if (ids.length !== sent.length) errors[key] = [pt(m, "uploadFailed", {})];
      normalized[key] = ids;
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);

  const final: Answers = { ...prior };
  for (const key of walk.visible) final[key] = normalized[key] ?? { status: "skipped" };
  for (const key of walk.notShown) final[key] = { status: "not_shown" };
  const exit = nextQuestion(def, final, resp, walk.visible[walk.visible.length - 1]);

  const order = new Map(def.questions.map((q, i) => [q.key, i]));
  const startIndex = order.get(startKey)!;
  const futureKeys = def.questions.slice(startIndex).map((q) => q.key);
  const newPath = [...path.filter((k) => (order.get(k) ?? 0) < startIndex), ...walk.visible];

  await db.$transaction(async (tx) => {
    // Everything from this page on is replaced (the path may have changed).
    await tx.answer.deleteMany({ where: { responseId, questionKey: { in: futureKeys } } });
    const rows: Prisma.AnswerCreateManyInput[] = [];
    const selections: Prisma.AnswerSelectionCreateManyInput[] = [];
    const surveyId = r.surveyId;
    for (const key of walk.visible) {
      const q = qByKey.get(key)!;
      const data = answerData(q, normalized[key] ?? null, otherTexts[key]);
      const id = makeRowId();
      rows.push({ id, responseId, surveyId, questionKey: key, questionType: q.type, ...data });
      // One row per chosen option, for fast results (Phase 4).
      for (const sel of selectionRows(q.type, data.valueOptions)) {
        selections.push({ answerId: id, responseId, surveyId, questionKey: key, ...sel });
      }
    }
    for (const key of walk.notShown) {
      rows.push({ responseId, surveyId, questionKey: key, questionType: qByKey.get(key)!.type, status: "NOT_SHOWN" });
    }
    if (rows.length) await tx.answer.createMany({ data: rows });
    if (selections.length) await tx.answerSelection.createMany({ data: selections });
    await tx.response.update({
      where: { id: responseId },
      data: { path: newPath, lastActivityAt: new Date(), status: "IN_PROGRESS" },
    });
  });

  if (exit.type === "end") return completeResponse(responseId);
  return currentStep(responseId);
}

/** Back to the previous page; its answers come back prefilled. */
export async function goBack(responseId: string): Promise<Step> {
  const r = await loadResponse(responseId);
  if (r.status === "COMPLETED") return currentStep(responseId);
  if (!r.survey.showBackButton) return currentStep(responseId);
  const def = await loadDefinition(r.versionId);
  const path = r.path as string[];
  if (path.length === 0) return currentStep(responseId);
  const pages = pageIndexes(def);
  const lastPage = pages.get(path[path.length - 1]);
  const kept = path.filter((k) => pages.get(k) !== lastPage);
  await db.response.update({ where: { id: responseId }, data: { path: kept, lastActivityAt: new Date() } });
  return currentStep(responseId);
}

export async function resumeResponse(resumeToken: string, surveyId: string): Promise<{ responseId: string; step: Step } | null> {
  const r = await db.response.findFirst({ where: { resumeToken, surveyId, deletedAt: null }, select: { id: true } });
  if (!r) return null;
  return { responseId: r.id, step: await currentStep(r.id) };
}

/* ------------------------------ completion ------------------------------ */

/**
 * Finishes a response in one transaction: re-checks the region quota and
 * the response limit with row locks, so the last place can only be taken
 * once, then updates all counts. Quality checks and the automatic close run
 * afterwards.
 */
export async function completeResponse(responseId: string, attempt = 0): Promise<Step> {
  const outcome = await db.$transaction(async (tx) => {
    const r = await loadResponse(responseId, tx);
    if (r.status === "COMPLETED") return { kind: "done" as const, r };
    const now = new Date();

    if (!r.isTest) {
      const [survey] = await tx.$queryRaw<{ completedCount: number; responseLimit: number | null }[]>`
        SELECT completedCount, responseLimit FROM surveys WHERE id = ${r.surveyId} FOR UPDATE`;
      const quota = r.regionId
        ? (
            await tx.$queryRaw<{ target: number; achieved: number }[]>`
              SELECT target, achieved FROM survey_quotas WHERE surveyId = ${r.surveyId} AND regionId = ${r.regionId} FOR UPDATE`
          )[0]
        : undefined;
      const full =
        (quota && quota.achieved >= quota.target) ||
        (survey.responseLimit != null && survey.completedCount >= survey.responseLimit);
      if (full) {
        await tx.response.update({ where: { id: responseId }, data: { status: "SCREENED_OUT", lastActivityAt: now } });
        return { kind: quota && quota.achieved >= quota.target ? ("quota" as const) : ("limit" as const), r };
      }
    }

    await tx.response.update({
      where: { id: responseId },
      data: {
        status: "COMPLETED",
        completedAt: now,
        lastActivityAt: now,
        durationSeconds: Math.max(0, Math.round((now.getTime() - r.startedAt.getTime()) / 1000)),
      },
    });
    if (!r.isTest) await adjustCounts(tx, r, 1);
    return { kind: "completed" as const, r };
  }, { timeout: 20_000 }).catch((e) => {
    // A deadlock means someone else completed at the same moment: try again.
    const text = String((e as { message?: string })?.message ?? "");
    if (attempt < 3 && ((e as { code?: string })?.code === "P2034" || /deadlock|1213/i.test(text))) return null;
    throw e;
  });

  if (outcome === null) return completeResponse(responseId, attempt + 1);
  const m = (await publicTexts());
  if (outcome.kind === "quota") return { type: "blocked", reason: "quota_full", message: m.quotaFull };
  if (outcome.kind === "limit") return { type: "blocked", reason: "limit_reached", message: m.limitReached };

  if (outcome.kind === "completed" && !outcome.r.isTest) {
    await runQualityChecks(responseId);
    const survey = await db.survey.findUnique({ where: { id: outcome.r.surveyId }, select: { completedCount: true, responseLimit: true } });
    if (survey?.responseLimit != null && survey.completedCount >= survey.responseLimit) {
      await closeSurveyAutomatically(outcome.r.surveyId, survey.responseLimit);
    }
    await notifyQuotaFull(outcome.r.surveyId, outcome.r.regionId);
  }
  const def = await loadDefinition(outcome.r.versionId);
  return { type: "end", responseId, thankYou: thankYou(def, outcome.r.language) };
}

/* ------------------------------ whole interviews (field app) ------------------------------ */

export interface CompleteAnswerInput {
  key: string;
  value?: unknown;
  status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN";
  answeredAt?: Date;
  /** Text typed for an "Other" option. */
  other?: string;
}

export interface CompleteResponseInput {
  surveyId: string;
  versionId: string;
  channel: ResponseChannel;
  language: string;
  respondent: { regionId?: string | null; customerType?: string | null; phone?: string | null };
  /** Already validated (see field-sync.ts). */
  answers: CompleteAnswerInput[];
  path: string[];
  outcome: "COMPLETED" | "REFUSED" | "STOPPED";
  stopReason?: string | null;
  startedAt: Date;
  completedAt: Date | null;
  clientResponseId: string;
  assignmentId?: string | null;
  collectedById?: string | null;
  fieldDeviceId?: string | null;
  gpsStart?: { lat: number; lng: number; accuracy: number } | null;
  gpsEnd?: { lat: number; lng: number; accuracy: number } | null;
  deviceStartedAt?: Date | null;
  clockOffsetSec?: number | null;
  receivedAt: Date;
  /** Field flags computed by the caller; added to the Phase 3 checks. */
  flags?: { code: string; reason: string; info?: boolean }[];
}

/**
 * Saves an interview collected elsewhere (field app) in one go: the
 * response, all answers and option selections, and the counts — in one
 * transaction. Field interviews are always accepted, even when the quota
 * filled up meanwhile, so an agent's work is never thrown away. Refused
 * interviews become SCREENED_OUT (no answers) and stopped ones ABANDONED;
 * neither counts.
 */
export async function recordCompleteResponse(input: CompleteResponseInput): Promise<{ id: string; number: number }> {
  const def = await loadDefinition(input.versionId);
  const qByKey = new Map(def.questions.map((q) => [q.key, q]));
  const status = input.outcome === "COMPLETED" ? "COMPLETED" : input.outcome === "REFUSED" ? "SCREENED_OUT" : "ABANDONED";
  const responseId = makeRowId();

  const created = await db.$transaction(async (tx) => {
    const r = await tx.response.create({
      data: {
        id: responseId,
        surveyId: input.surveyId,
        versionId: input.versionId,
        channel: input.channel,
        language: input.language,
        status,
        regionId: input.respondent.regionId ?? null,
        customerType: input.respondent.customerType ?? null,
        ...phoneColumns(input.respondent.phone),
        path: input.outcome === "REFUSED" ? [] : input.path,
        startedAt: input.startedAt,
        lastActivityAt: input.completedAt ?? input.startedAt,
        completedAt: status === "COMPLETED" ? input.completedAt : null,
        durationSeconds: status === "COMPLETED" && input.completedAt ? Math.max(0, Math.round((input.completedAt.getTime() - input.startedAt.getTime()) / 1000)) : null,
        clientResponseId: input.clientResponseId,
        assignmentId: input.assignmentId ?? null,
        collectedById: input.collectedById ?? null,
        fieldDeviceId: input.fieldDeviceId ?? null,
        gpsStartLat: input.gpsStart?.lat ?? null,
        gpsStartLng: input.gpsStart?.lng ?? null,
        gpsStartAccuracyM: input.gpsStart ? Math.round(input.gpsStart.accuracy) : null,
        gpsEndLat: input.gpsEnd?.lat ?? null,
        gpsEndLng: input.gpsEnd?.lng ?? null,
        gpsEndAccuracyM: input.gpsEnd ? Math.round(input.gpsEnd.accuracy) : null,
        deviceStartedAt: input.deviceStartedAt ?? null,
        clockOffsetSec: input.clockOffsetSec ?? null,
        receivedAt: input.receivedAt,
        stopReason: input.stopReason?.slice(0, 60) ?? null,
      },
      select: { id: true, number: true, surveyId: true, regionId: true, shareLinkId: true, assignmentId: true },
    });

    if (input.outcome !== "REFUSED") {
      const rows: Prisma.AnswerCreateManyInput[] = [];
      const selections: Prisma.AnswerSelectionCreateManyInput[] = [];
      for (const a of input.answers) {
        const q = qByKey.get(a.key);
        if (!q) continue;
        const id = makeRowId();
        if (a.status !== "ANSWERED") {
          rows.push({ id, responseId, surveyId: input.surveyId, questionKey: a.key, questionType: q.type, status: a.status, answeredAt: a.answeredAt ?? input.startedAt });
          continue;
        }
        const check = checkAnswer({ ...q, isRequired: false }, a.value);
        let value = check.ok ? check.value : null;
        if (q.type === "FILE_UPLOAD" && Array.isArray(value)) {
          // Only files this device uploaded for this interview and question.
          const ids = input.fieldDeviceId
            ? await attachFieldFiles(tx, { responseId, deviceId: input.fieldDeviceId, clientResponseId: input.clientResponseId, questionKey: a.key, ids: value as string[] })
            : [];
          value = ids.length ? ids : null;
        }
        const data = answerData(q, value, a.other);
        rows.push({ id, responseId, surveyId: input.surveyId, questionKey: a.key, questionType: q.type, ...data, answeredAt: a.answeredAt ?? input.startedAt });
        for (const sel of selectionRows(q.type, data.valueOptions)) {
          selections.push({ answerId: id, responseId, surveyId: input.surveyId, questionKey: a.key, ...sel });
        }
      }
      if (rows.length) await tx.answer.createMany({ data: rows });
      if (selections.length) await tx.answerSelection.createMany({ data: selections });
    }

    if (r.assignmentId) {
      await tx.fieldAssignment.updateMany({ where: { id: r.assignmentId, status: "NOT_STARTED" }, data: { status: "IN_PROGRESS" } });
    }
    if (status === "COMPLETED") await adjustCounts(tx, r, 1);
    return r;
  }, { timeout: 20_000 });

  if (status === "COMPLETED") {
    await runQualityChecks(created.id, input.flags ?? []);
    const survey = await db.survey.findUnique({ where: { id: input.surveyId }, select: { completedCount: true, responseLimit: true } });
    if (survey?.responseLimit != null && survey.completedCount >= survey.responseLimit) {
      await closeSurveyAutomatically(input.surveyId, survey.responseLimit);
    }
    await notifyQuotaFull(input.surveyId, created.regionId);
  }
  const { invalidateSurvey } = await import("../analytics/cache");
  invalidateSurvey(input.surveyId);
  return { id: created.id, number: created.number };
}
