import type { AnalyticsFilter } from "@/lib/validation/analytics";
import type { CurrentUser } from "../authorize";
import { describeFilters } from "../analytics/describe";
import type { Scope } from "../analytics/countable";
import { formatNumber } from "../quality/checks";
import { msg } from "../messages";
import { logActivity } from "./activity-log";
import { exportGate } from "../security/exports";
import { TEXT_RESULT_TYPES } from "@/lib/analytics-types";
import { localStamp } from "../analytics/dates";
import { responseSql } from "../analytics/filters";
import { db } from "../db";
import { addAnswersSheet, EXPORT_LIMIT } from "./response-export";
import { addCrosstabSheet, addQuestionSheet, addSummarySheet, addTextSheet, newWorkbook, workbookBuffer, type TextRow } from "./report-excel";
import { allTextAnswers, getCrosstab, getQuestions, getSummary, type ResultsSurvey } from "./results";
import type { CrosstabInput, TextQuery } from "@/lib/validation/analytics";

async function log(user: CurrentUser, s: ResultsSurvey, f: AnalyticsFilter, what: string) {
  await logActivity(
    {
      action: "results_exported",
      module: "reports",
      subject: { type: "Survey", id: s.id, label: `${s.code} ${s.title}` },
      description: msg("activity.reports.results_exported", { code: s.code, what, filters: await describeFilters(f) }),
      changes: { filters: JSON.parse(JSON.stringify(f)) },
    },
    { actor: { id: user.id, name: user.name } },
  );
}

const stamp = () => localStamp(new Date()).slice(0, 10);

/** Rows from allTextAnswers() for an Excel text sheet. */
export function textRowsOf(rows: Record<string, unknown>[]): TextRow[] {
  return rows.map((r) => ({ ref: formatNumber(Number(r.num)), text: String(r.t), region: r.region == null ? null : String(r.region), language: String(r.lang), at: new Date(r.at as Date) }));
}
const reasonOf = (r?: string | null) => r ?? null;

/**
 * The responses the results count for this filter (same rule as the summary
 * and question tables), oldest first.
 */
async function countedResponseIds(scope: Scope, s: ResultsSurvey, f: AnalyticsFilter) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT r.id FROM responses r
    WHERE ${responseSql(scope, f, { surveyId: s.id })}
    ORDER BY COALESCE(r.completedAt, r.lastActivityAt), r.number
    LIMIT ${EXPORT_LIMIT}`;
  return rows.map((r) => r.id);
}

/** Summary, every question's table, and every counted response's answers, in one workbook. */
export async function exportResults(user: CurrentUser, scope: Scope, s: ResultsSurvey, f: AnalyticsFilter, lang: string, reason?: string | null) {
  const ids = await countedResponseIds(scope, s, f);
  const { watermark } = await exportGate(user, { kind: "results", rows: ids.length, surveyId: s.id, reason: reasonOf(reason) });
  const [summary, questions] = await Promise.all([getSummary(scope, s, f, lang), getQuestions(scope, s, f, lang)]);
  const wb = newWorkbook(watermark);
  addSummarySheet(wb, summary, { title: s.title, survey: `${s.code} ${s.title}`, filters: await describeFilters(f), generated: localStamp(new Date()) });
  for (const q of questions) {
    // Text questions: every answer, not only the latest few shown on screen.
    const texts = TEXT_RESULT_TYPES.includes(q.type) ? textRowsOf(await allTextAnswers(scope, s, q.key, { ...f, page: 1, other: false })) : undefined;
    addQuestionSheet(wb, q, texts);
  }
  // Each respondent's answers; the file opens on this sheet.
  const responses = await addAnswersSheet(wb, s, ids);
  wb.views = [{ x: 0, y: 0, width: 10000, height: 20000, firstSheet: 0, activeTab: wb.worksheets.indexOf(responses), visibility: "visible" }];
  await log(user, s, f, "Excel");
  return { buffer: await workbookBuffer(wb), filename: `${s.code} results ${stamp()}.xlsx` };
}

export async function exportCrosstab(user: CurrentUser, scope: Scope, s: ResultsSurvey, input: CrosstabInput, lang: string, reason?: string | null) {
  const { watermark } = await exportGate(user, { kind: "crosstab", rows: 0, surveyId: s.id, reason: reasonOf(reason) });
  const x = await getCrosstab(scope, s, input, lang);
  const wb = newWorkbook(watermark);
  addCrosstabSheet(wb, x);
  await log(user, s, input.filters, msg("reports.excel.crosstabWhat", { row: input.rowKey }));
  return { buffer: await workbookBuffer(wb), filename: `${s.code} cross-tab ${input.rowKey} ${stamp()}.xlsx` };
}

export async function exportTexts(user: CurrentUser, scope: Scope, s: ResultsSurvey, key: string, q: TextQuery, reason?: string | null) {
  const rows = await allTextAnswers(scope, s, key, q, 100_000);
  const { watermark } = await exportGate(user, { kind: "texts", rows: rows.length, surveyId: s.id, reason: reasonOf(reason) });
  const wb = newWorkbook(watermark);
  addTextSheet(wb, key, textRowsOf(rows));
  await log(user, s, q, msg("reports.excel.textWhat", { key }));
  return { buffer: await workbookBuffer(wb), filename: `${s.code} ${key} answers ${stamp()}.xlsx` };
}
