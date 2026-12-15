import { TEXT_RESULT_TYPES, type CompareResult, type CrosstabResult, type QuestionResult, type SummaryResult } from "@/lib/analytics-types";
import { parseColumn } from "@/lib/crosstab-column";
import { analyticsFilterSchema, type AnalyticsFilter } from "@/lib/validation/analytics";
import type { ReportSection } from "@/lib/validation/report";
import { describeFilters } from "../analytics/describe";
import { msg } from "../messages";
import { filterRange } from "../analytics/filters";
import type { Scope } from "../analytics/countable";
import { formatNumber } from "../quality/checks";
import { allTextAnswers, getCompare, getCrosstab, getQuestions, getSummary, languageFor, resultsSurvey } from "./results";

/**
 * Everything one report shows, computed with the scope of the user it runs
 * for (the viewer, or a schedule's owner). Relative date ranges are fixed
 * at the moment the report is generated.
 */
export interface ReportData {
  title: string;
  subtitle: string | null;
  language: string;
  sections: ReportSection[];
  survey: { id: string; code: string; title: string; startAt: string | null; endAt: string | null; channels: string[] };
  filtersText: string;
  rangeText: string;
  preparedBy: string;
  generatedAt: string;
  summary: SummaryResult;
  questions: QuestionResult[];
  crosstabs: Record<string, CrosstabResult>;
  comparisons: Record<string, CompareResult>;
  /** Text answers per question (the latest 10 for the PDF; every answer for Excel). */
  texts: Record<string, { ref: string; text: string; region: string | null; language: string; at: string }[]>;
}

const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Mogadishu" }).format(d);

export async function buildReportData(
  scope: Scope,
  report: { title: string; subtitle: string | null; surveyId: string; language: string; filters: unknown; sections: unknown },
  preparedBy: string,
  now = new Date(),
  options: { textLimit?: number } = {},
): Promise<ReportData> {
  const s = await resultsSurvey(scope, report.surveyId);
  const lang = languageFor(s, report.language);
  const parsed = analyticsFilterSchema.parse(report.filters ?? {});
  // Fix the window now, so the whole report uses the same dates.
  const range = filterRange(parsed, now);
  const f: AnalyticsFilter = { ...parsed, relativeRange: undefined, dateFrom: range.from ?? undefined, dateTo: range.to ? new Date(range.to.getTime() - 1) : undefined };
  const sections = (report.sections as ReportSection[]) ?? [];

  const [summary, questions] = await Promise.all([getSummary(scope, s, f, lang), getQuestions(scope, s, f, lang)]);
  const crosstabs: ReportData["crosstabs"] = {};
  const comparisons: ReportData["comparisons"] = {};
  const texts: ReportData["texts"] = {};
  await Promise.all(
    sections.map(async (sec) => {
      if (sec.type === "crosstab" && sec.questionKey) {
        crosstabs[sec.id] = await getCrosstab(scope, s, { rowKey: sec.questionKey, column: parseColumn(sec.column ?? "field:region"), filters: f }, lang).catch(() => undefined as never);
      }
      if (sec.type === "comparison" && sec.compare) {
        const side = (x: NonNullable<ReportSection["compare"]>["a"]) => ({ value: x.value, dateFrom: x.dateFrom ? new Date(x.dateFrom) : undefined, dateTo: x.dateTo ? new Date(x.dateTo) : undefined });
        comparisons[sec.id] = await getCompare(scope, s, { by: sec.compare.by, a: side(sec.compare.a), b: side(sec.compare.b), filters: f }, lang);
      }
      if (sec.type === "texts") {
        const keys = sec.questionKey ? [sec.questionKey] : questions.filter((q) => TEXT_RESULT_TYPES.includes(q.type)).map((q) => q.key);
        for (const key of keys) {
          const rows = await allTextAnswers(scope, s, key, { ...f, page: 1, other: false }, options.textLimit ?? 10);
          texts[key] = rows.map((r) => ({
            ref: formatNumber(Number(r.num)),
            text: String(r.t),
            region: r.region == null ? null : String(r.region),
            language: String(r.lang),
            at: new Date(r.at as Date).toISOString(),
          }));
        }
      }
    }),
  );

  return {
    title: report.title,
    subtitle: report.subtitle,
    language: lang,
    sections,
    survey: {
      id: s.id,
      code: s.code,
      title: s.title,
      startAt: s.startAt?.toISOString() ?? null,
      endAt: s.endAt?.toISOString() ?? null,
      channels: s.channels.map((c) => c.channel),
    },
    filtersText: await describeFilters(parsed),
    rangeText: range.from
      ? `${day(range.from)} – ${range.to ? day(new Date(range.to.getTime() - 1)) : day(now)}`
      : s.startAt
        ? `${day(s.startAt)} – ${range.to ? day(new Date(range.to.getTime() - 1)) : day(now)}`
        : msg("reports.periodUpTo", { date: range.to ? day(new Date(range.to.getTime() - 1)) : day(now) }),
    preparedBy,
    generatedAt: now.toISOString(),
    summary,
    questions,
    crosstabs,
    comparisons,
    texts,
  };
}
