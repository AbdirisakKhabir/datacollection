import { Prisma } from "@/generated/prisma/client";
import { TEXT_RESULT_TYPES, type QuestionResult, type TextAnswer } from "@/lib/analytics-types";
import type { AnalyticsFilter, CompareInput, CrosstabInput, TextQuery } from "@/lib/validation/analytics";
import { questionResults, summaryResult, type SummaryOptions } from "../analytics/aggregate";
import { cached, ttlFor } from "../analytics/cache";
import { compare } from "../analytics/compare";
import { scopeKey, type Scope } from "../analytics/countable";
import { crosstab } from "../analytics/crosstab";
import { filterKey, responseSql } from "../analytics/filters";
import { mergedQuestions } from "../analytics/questions";
import { topWords, wordPattern } from "../analytics/text";
import { formatNumber } from "../quality/checks";
import { db } from "../db";
import { ConflictError, NotFoundError } from "../errors";
import { msg } from "../messages";
import { enabledLanguages, surveyScopeWhere } from "./surveys";

/**
 * Survey results (spec §5–8): the analytics modules behind permission,
 * region scope and a short cache. Read-only.
 */

/** A survey the user (or a schedule owner's scope) may see, with what results need. */
export async function resultsSurvey(scope: Scope, surveyId: string) {
  const survey = await db.survey.findFirst({
    where: { id: surveyId, ...surveyScopeWhere(scope) },
    include: {
      quotas: { include: { region: { select: { id: true, name: true } } } },
      languages: true,
      currentVersion: { select: { id: true, versionNo: true } },
      versions: { where: { status: { not: "DRAFT" } }, select: { id: true, versionNo: true }, orderBy: { versionNo: "asc" } },
      shareLinks: { select: { id: true, name: true, source: true }, orderBy: { createdAt: "asc" } },
      category: { select: { name: true } },
      channels: true,
    },
  });
  if (!survey) throw new NotFoundError(msg("api.surveyNotFound"));
  if (!survey.currentVersionId) throw new ConflictError(msg("api.noResultsYet"));
  const merged = await mergedQuestions(survey.id, survey.currentVersionId);
  return { ...survey, merged, languageCodes: enabledLanguages(survey) };
}

export type ResultsSurvey = Awaited<ReturnType<typeof resultsSurvey>>;

function key(s: ResultsSurvey, kind: string, scope: Scope, f: AnalyticsFilter, ...extra: unknown[]) {
  return `results|${s.id}|${kind}|${scopeKey(scope)}|${filterKey(f)}|${JSON.stringify(extra)}`;
}

export function languageFor(s: ResultsSurvey, lang?: string | null) {
  return lang && s.languageCodes.includes(lang) ? lang : s.defaultLanguage;
}

export function getSummary(scope: Scope, s: ResultsSurvey, f: AnalyticsFilter, lang: string, o: SummaryOptions = {}) {
  return cached(key(s, "summary", scope, f, lang, o.npsKey, o.csatKey), ttlFor(s.status), () =>
    summaryResult(scope, s, s.merged.current, s.merged.questions, f, lang, o),
  );
}

export function getQuestions(scope: Scope, s: ResultsSurvey, f: AnalyticsFilter, lang: string): Promise<QuestionResult[]> {
  return cached(key(s, "questions", scope, f, lang), ttlFor(s.status), () =>
    questionResults(scope, s.id, s.merged.current, s.merged.questions, f, lang),
  );
}

export function getCrosstab(scope: Scope, s: ResultsSurvey, input: CrosstabInput, lang: string) {
  return cached(key(s, "crosstab", scope, input.filters, lang, input.rowKey, input.column), ttlFor(s.status), () =>
    crosstab(scope, s.id, s.merged.current, s.merged.questions, input, lang),
  );
}

export function getCompare(scope: Scope, s: ResultsSurvey, input: CompareInput, lang: string) {
  return cached(key(s, "compare", scope, input.filters, lang, input.by, input.a, input.b), ttlFor(s.status), () =>
    compare(scope, s.id, s.merged.current, s.merged.questions, input, lang),
  );
}

/* ------------------------------ text answers ------------------------------ */

function textWhere(scope: Scope, s: ResultsSurvey, questionKey: string, q: TextQuery) {
  const base = responseSql(scope, q, { surveyId: s.id, partial: true });
  const kind = q.other
    ? Prisma.sql`a.questionType IN ('SINGLE_CHOICE', 'MULTIPLE_CHOICE')`
    : Prisma.sql`a.questionType IN (${Prisma.join([...TEXT_RESULT_TYPES])}) AND a.status = 'ANSWERED'`;
  const parts = [Prisma.sql`a.surveyId = ${s.id}`, Prisma.sql`a.questionKey = ${questionKey}`, Prisma.sql`a.valueText IS NOT NULL`, kind, base];
  if (q.search) parts.push(Prisma.sql`a.valueText LIKE ${`%${q.search.replace(/[%_\\]/g, "\\$&")}%`}`);
  if (q.word) parts.push(Prisma.sql`REGEXP_LIKE(a.valueText, ${wordPattern(q.word)}, 'i')`);
  return Prisma.join(parts, " AND ");
}

export const TEXT_PAGE_SIZE = 50;

export async function getTextAnswers(scope: Scope, s: ResultsSurvey, questionKey: string, q: TextQuery) {
  if (!s.merged.questions.some((x) => x.key === questionKey)) throw new NotFoundError(msg("api.questionNotFound"));
  const where = textWhere(scope, s, questionKey, q);
  const [rows, total] = await Promise.all([
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT r.id AS rid, r.number AS num, a.valueText AS t, rg.name AS region, r.language AS lang, a.answeredAt AS at
      FROM answers a JOIN responses r ON r.id = a.responseId LEFT JOIN regions rg ON rg.id = r.regionId
      WHERE ${where}
      ORDER BY a.answeredAt DESC, a.id DESC
      LIMIT ${TEXT_PAGE_SIZE} OFFSET ${(q.page - 1) * TEXT_PAGE_SIZE}`,
    db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM answers a JOIN responses r ON r.id = a.responseId WHERE ${where}`,
  ]);
  const n = Number(total[0]?.n ?? 0);
  const data: TextAnswer[] = rows.map((r) => ({
    responseId: String(r.rid),
    ref: formatNumber(Number(r.num)),
    text: String(r.t),
    region: r.region == null ? null : String(r.region),
    language: String(r.lang),
    at: new Date(r.at as Date).toISOString(),
  }));
  return { data, meta: { page: q.page, perPage: TEXT_PAGE_SIZE, total: n, lastPage: Math.max(1, Math.ceil(n / TEXT_PAGE_SIZE)) } };
}

/** All matching texts (capped) — for top words and the Excel download. */
export async function allTextAnswers(scope: Scope, s: ResultsSurvey, questionKey: string, q: TextQuery, cap = 20_000) {
  const where = textWhere(scope, s, questionKey, { ...q, word: undefined });
  return db.$queryRaw<Record<string, unknown>[]>`
    SELECT r.number AS num, a.valueText AS t, rg.name AS region, r.language AS lang, a.answeredAt AS at
    FROM answers a JOIN responses r ON r.id = a.responseId LEFT JOIN regions rg ON rg.id = r.regionId
    WHERE ${where} ORDER BY a.answeredAt DESC LIMIT ${cap}`;
}

export function getTopWords(scope: Scope, s: ResultsSurvey, questionKey: string, q: TextQuery) {
  return cached(key(s, "words", scope, q, questionKey, q.other, q.search), ttlFor(s.status), async () =>
    topWords((await allTextAnswers(scope, s, questionKey, q)).map((r) => String(r.t))),
  );
}

/* ------------------------------ insights ------------------------------ */

/** Data analysis and insights (drivers, segments, opportunities, trend), cached like the other results. */
export async function getInsights(scope: Scope, s: ResultsSurvey, f: AnalyticsFilter, lang: string, targetKey?: string | null, targetOption?: string | null) {
  const { surveyInsights } = await import("../analytics/insights");
  return cached(key(s, "insights", scope, f, lang, targetKey ?? "", targetOption ?? ""), ttlFor(s.status), () => surveyInsights(scope, s, f, { language: lang, targetKey, targetOption }));
}
