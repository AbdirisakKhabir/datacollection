"use client";

import ExportButton from "@/components/common/export-button";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import TrendLine from "@/components/charts/trend-line";
import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { formatDuration } from "@/components/responses/status-badge";
import SummaryTile from "@/components/responses/summary/summary-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DownloadIcon, PrinterIcon } from "@/icons";
import type { QuestionResult, SeriesPoint, SummaryResult } from "@/lib/analytics-types";
import { api, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import ChartTableCard from "../common/chart-table-card";
import DataTable from "../common/data-table";
import PeriodFilter from "../common/period-filter";
import { useUrlState } from "../common/use-url-state";
import QuestionSection from "./question-section";
import { SURVEY_REPORT_KEYS, SURVEY_REPORT_RANGES, type ReportSurvey } from "./types";

/** Reports › Survey report: one survey over a date range, with charts and tables. */
export default function SurveyReport({ surveys }: { surveys: ReportSurvey[] }) {
  const t = useTranslations("analysisReports.survey");
  const ts = useTranslations("share.sources");
  const tc = useTranslations("responses.channels");
  const tst = useTranslations("surveys.status");
  const format = useFormatter();
  const can = useCan();
  const { values, update } = useUrlState(SURVEY_REPORT_KEYS);
  const survey = surveys.find((s) => s.id === values.surveyId);

  // The results API takes the shared analytics filter: a relative range, or custom dates.
  const query = toQuery(
    values.range === "custom"
      ? { dateFrom: values.from || undefined, dateTo: values.to || undefined }
      : { relativeRange: values.range || undefined },
  );
  const summary = useQuery({
    queryKey: ["survey-report-summary", survey?.id, query],
    queryFn: () => api<{ data: SummaryResult }>(`/api/surveys/${survey!.id}/results/summary${query}`).then((r) => r.data),
    enabled: Boolean(survey),
    placeholderData: keepPreviousData,
  });
  const questions = useQuery({
    queryKey: ["survey-report-questions", survey?.id, query],
    queryFn: () => api<{ data: QuestionResult[] }>(`/api/surveys/${survey!.id}/results/questions${query}`).then((r) => r.data),
    enabled: Boolean(survey),
    placeholderData: keepPreviousData,
  });

  const n = (v: number) => format.number(v);
  const share = (count: number, base: number) => (base ? Math.round((count / base) * 1000) / 10 : null);
  const pct = (v: number | null) => (v == null ? "–" : `${v}%`);
  const sourceLabel = (s: string) => (ts.has(s) ? ts(s) : tc.has(s) ? tc(s) : s);
  const periodText = !values.range ? t("allTime") : values.range === "custom" ? `${values.from || "…"} – ${values.to || "…"}` : t(`rangeNames.${values.range}`);
  const s = summary.data;

  const seriesTable = (rows: SeriesPoint[], label: string, render: (p: SeriesPoint) => string, base: number) => (
    <DataTable
      rows={rows}
      rowKey={(p) => p.label}
      empty={t("none")}
      columns={[
        { key: "l", label, render },
        { key: "n", label: t("cols.completed"), align: "end", render: (p) => n(p.count) },
        { key: "p", label: t("cols.share"), align: "end", render: (p) => pct(share(p.count, base)) },
      ]}
      footer={[t("total"), n(rows.reduce((a, p) => a + p.count, 0)), rows.length ? "100%" : ""]}
    />
  );

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        items={[{ label: t("crumb"), href: "/reports" }]}
        description={t("subtitle")}
        actions={
          survey && (
            <div className="flex flex-wrap gap-2 print:hidden">
              <Button variant="outline" onClick={() => window.print()}>
                <PrinterIcon className="size-4" />
                {t("print")}
              </Button>
              {can("reports.export") && (
                <ExportButton url={`/api/surveys/${survey.id}/results/export${query}`}>
                  <DownloadIcon className="size-4" />
                  {t("export")}
                </ExportButton>
              )}
            </div>
          )
        }
      />
      <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-gray-200 bg-gray-50/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 print:hidden dark:border-gray-800 dark:bg-gray-900/95">
        <div className="flex flex-wrap items-center gap-2 [&>*]:w-auto [&>*]:min-w-40">
          <OptionSelect size="sm" className="min-w-72" value={values.surveyId} onChange={(surveyId) => update({ surveyId })} options={surveys.map((x) => ({ value: x.id, label: `${x.code} ${x.title}` }))} placeholder={t("chooseSurvey")} ariaLabel={t("survey")} />
          <PeriodFilter ranges={SURVEY_REPORT_RANGES} range={values.range} from={values.from} to={values.to} allLabel={t("allTime")} onChange={update} />
        </div>
      </div>

      {!survey ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-white/3 dark:text-gray-400">
          {surveys.length ? t("pickSurvey") : t("noSurveys")}
        </p>
      ) : summary.isError ? (
        <p className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-red-600 dark:border-gray-800 dark:bg-white/3">{summary.error instanceof Error ? summary.error.message : t("error")}</p>
      ) : !s ? (
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <ComponentCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-gray-500 dark:text-gray-400">{survey.code}</p>
                <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{survey.title}</h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  {[survey.category, tst.has(survey.status) ? tst(survey.status) : survey.status].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="text-end text-sm text-gray-600 dark:text-gray-400">
                <p>{t("periodLabel", { period: periodText })}</p>
                <p className="text-xs">{t("generated", { at: format.dateTime(new Date(), { dateStyle: "medium", timeStyle: "short" }) })}</p>
              </div>
            </div>
          </ComponentCard>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <SummaryTile label={t("kpis.completed")} value={n(s.completed)} hint={s.responseLimit ? t("kpis.ofLimit", { limit: n(s.responseLimit) }) : undefined} />
            <SummaryTile label={t("kpis.completionRate")} value={pct(s.completionRate)} hint={t("kpis.started", { count: n(s.started) })} />
            <SummaryTile label={t("kpis.medianTime")} value={formatDuration(s.medianSeconds)} />
            <SummaryTile label={t("kpis.flagged")} value={n(s.flagged)} tone={s.flagged ? "warning" : "default"} />
            {s.nps && <SummaryTile label={t("kpis.nps")} value={String(s.nps.score)} hint={t("kpis.npsDetail", { promoters: s.nps.promotersPct, detractors: s.nps.detractorsPct, n: n(s.nps.n) })} />}
            {s.csat && <SummaryTile label={t("kpis.csat")} value={pct(s.csat.value)} hint={s.csat.average != null ? t("kpis.average", { average: s.csat.average }) : undefined} />}
          </div>

          {s.findings.length > 0 && (
            <ComponentCard title={t("findings")}>
              <ul className="list-disc space-y-1.5 ps-5 text-sm text-gray-700 dark:text-gray-300">
                {s.findings.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </ComponentCard>
          )}

          <ChartTableCard
            title={t(s.overTimeUnit === "week" ? "overTimeWeekly" : "overTime")}
            chart={<TrendLine data={s.overTime} />}
            table={
              <div className="max-h-72 overflow-y-auto custom-scrollbar">
                {seriesTable(s.overTime.filter((p) => p.count > 0), t("cols.date"), (p) => format.dateTime(new Date(`${p.label}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" }), s.completed)}
              </div>
            }
          />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ChartTableCard
              title={t("byRegion")}
              chart={s.byRegion.length ? <HorizontalBars data={s.byRegion.map((r) => ({ label: r.label === "—" ? t("notGiven") : r.label, count: r.count, pct: share(r.count, s.completed) }))} /> : null}
              table={seriesTable(s.byRegion, t("cols.region"), (p) => (p.label === "—" ? t("notGiven") : p.label), s.completed)}
            />
            <ChartTableCard
              title={t("bySource")}
              chart={s.bySource.length ? <HorizontalBars color={BRAND.blue} data={s.bySource.map((r) => ({ label: sourceLabel(r.label), count: r.count, pct: share(r.count, s.completed) }))} /> : null}
              table={seriesTable(s.bySource, t("cols.source"), (p) => sourceLabel(p.label), s.completed)}
            />
          </div>

          {s.quotas.length > 0 && (
            <ComponentCard title={t("quotas")}>
              <DataTable
                rows={s.quotas}
                rowKey={(q) => q.region}
                empty={t("none")}
                columns={[
                  { key: "r", label: t("cols.region"), render: (q) => q.region },
                  { key: "t", label: t("cols.target"), align: "end", render: (q) => n(q.target) },
                  { key: "a", label: t("cols.achieved"), align: "end", render: (q) => n(q.achieved) },
                  { key: "p", label: t("cols.progress"), align: "end", render: (q) => pct(share(Math.min(q.achieved, q.target), q.target)) },
                ]}
              />
            </ComponentCard>
          )}

          <section className="space-y-4">
            <h2 className="text-base font-semibold text-gray-800 dark:text-white/90">{t("questions")}</h2>
            {!questions.data ? (
              <div className="grid gap-6 xl:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
            ) : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {questions.data.filter((q) => !q.removed).map((q) => (
                  <QuestionSection key={q.key} q={q} />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
