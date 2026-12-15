"use client";

import ExportButton from "@/components/common/export-button";
import HorizontalBars from "@/components/charts/horizontal-bars";
import TrendLine from "@/components/charts/trend-line";
import { BRAND } from "@/components/charts/palette";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { formatDuration } from "@/components/responses/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { DownloadIcon } from "@/icons";
import { api, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import ChartTableCard from "../common/chart-table-card";
import DataTable from "../common/data-table";
import { useUrlState } from "../common/use-url-state";
import PrimaryFiltersBar from "./filters";
import KpiGrid from "./kpi-grid";
import { PRIMARY_KEYS, type PrimaryAnalysis, type PrimaryOptions } from "./types";

const DEFAULTS = { range: "last30" };

/** Reports › Primary analysis: everything collected, with filters, charts and tables. */
export default function PrimaryAnalysisReport({ options }: { options: PrimaryOptions }) {
  const t = useTranslations("analysisReports.primary");
  const tr = useTranslations("responses");
  const ts = useTranslations("surveys.status");
  const format = useFormatter();
  const can = useCan();
  const { values, update, reset } = useUrlState(PRIMARY_KEYS, DEFAULTS);
  const query = toQuery(values);
  const { data, isFetching } = useQuery({
    queryKey: ["primary-analysis", query],
    queryFn: () => api<{ data: PrimaryAnalysis }>(`/api/analysis/primary${query}`).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  const n = (v: number) => format.number(v);
  const pct = (v: number | null) => (v == null ? "–" : `${v}%`);
  const total = (rows: { count: number }[]) => rows.reduce((a, r) => a + r.count, 0);
  const period = data ? [data.range.from && format.dateTime(new Date(data.range.from), { dateStyle: "medium" }), data.range.to && format.dateTime(new Date(Date.parse(data.range.to) - 1), { dateStyle: "medium" })].filter(Boolean).join(" – ") : "";

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        items={[{ label: t("crumb"), href: "/reports" }]}
        description={t("subtitle")}
        actions={
          can("reports.export") && (
            <ExportButton url={`/api/analysis/primary/export${query}`}>
              <DownloadIcon className="size-4" />
              {t("export")}
            </ExportButton>
          )
        }
      />
      <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-gray-200 bg-gray-50/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-gray-800 dark:bg-gray-900/95">
        <PrimaryFiltersBar value={values} options={options} onChange={update} onReset={reset} />
        {period && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("period", { period })}{isFetching ? ` · ${t("loading")}` : ""}</p>}
      </div>

      {!data ? (
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <KpiGrid k={data.kpis} />

          <ChartTableCard
            title={t("charts.overTime")}
            desc={data.overTimeUnit === "week" ? t("perWeek") : t("perDay")}
            chart={data.overTime.some((p) => p.count) ? <TrendLine data={data.overTime} /> : <p className="text-sm text-gray-500">{t("empty")}</p>}
            table={
              <div className="max-h-72 overflow-y-auto custom-scrollbar">
                <DataTable
                  rows={data.overTime.filter((p) => p.count > 0)}
                  rowKey={(p) => p.label}
                  empty={t("empty")}
                  columns={[
                    { key: "d", label: data.overTimeUnit === "week" ? t("cols.week") : t("cols.date"), render: (p) => format.dateTime(new Date(`${p.label}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" }) },
                    { key: "n", label: t("cols.completed"), align: "end", render: (p) => n(p.count) },
                  ]}
                  footer={[t("total"), n(total(data.overTime))]}
                />
              </div>
            }
          />

          <ChartTableCard
            title={t("tables.surveys")}
            chart={data.bySurvey.length ? <HorizontalBars data={data.bySurvey.slice(0, 10).map((s) => ({ label: s.code, count: s.completed }))} showPct={false} /> : null}
            table={
              <DataTable
                rows={data.bySurvey}
                rowKey={(s) => s.id}
                empty={t("empty")}
                columns={[
                  { key: "survey", label: t("cols.survey"), render: (s) => (can("reports.view") ? <Link href={`/reports/survey-report?surveyId=${s.id}`} className="text-brand-500 hover:text-brand-600 dark:text-brand-400"><span className="font-mono text-xs">{s.code}</span> {s.title}</Link> : `${s.code} ${s.title}`) },
                  { key: "status", label: t("cols.status"), render: (s) => (ts.has(s.status) ? ts(s.status) : s.status) },
                  { key: "collected", label: t("cols.collected"), align: "end", render: (s) => n(s.collected) },
                  { key: "completed", label: t("cols.completed"), align: "end", render: (s) => n(s.completed) },
                  { key: "rate", label: t("cols.completionRate"), align: "end", render: (s) => pct(s.completionRate) },
                  { key: "flagged", label: t("cols.flagged"), align: "end", render: (s) => n(s.flagged) },
                  { key: "avg", label: t("cols.avgSeconds"), align: "end", render: (s) => formatDuration(s.avgSeconds) },
                  { key: "last", label: t("cols.lastAt"), align: "end", render: (s) => (s.lastAt ? format.dateTime(new Date(s.lastAt), { dateStyle: "medium" }) : "–") },
                ]}
                footer={[t("total"), "", n(data.bySurvey.reduce((a, s) => a + s.collected, 0)), n(data.bySurvey.reduce((a, s) => a + s.completed, 0)), "", n(data.bySurvey.reduce((a, s) => a + s.flagged, 0)), "", ""]}
              />
            }
          />

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ChartTableCard
              title={t("tables.regions")}
              chart={data.byRegion.length ? <HorizontalBars data={data.byRegion.map((r) => ({ label: r.region ?? t("noRegion"), count: r.count, pct: r.pct }))} /> : null}
              table={
                <DataTable
                  rows={data.byRegion}
                  rowKey={(r) => r.regionId ?? "none"}
                  empty={t("empty")}
                  columns={[
                    { key: "r", label: t("cols.region"), render: (r) => r.region ?? t("noRegion") },
                    { key: "n", label: t("cols.completed"), align: "end", render: (r) => n(r.count) },
                    { key: "p", label: t("cols.share"), align: "end", render: (r) => pct(r.pct) },
                  ]}
                  footer={[t("total"), n(total(data.byRegion)), "100%"]}
                />
              }
            />
            <ChartTableCard
              title={t("tables.channels")}
              chart={data.byChannel.length ? <HorizontalBars data={data.byChannel.map((c) => ({ label: tr(`channels.${c.channel}`), count: c.count, pct: c.pct }))} color={BRAND.blue} /> : null}
              table={
                <DataTable
                  rows={data.byChannel}
                  rowKey={(c) => c.channel}
                  empty={t("empty")}
                  columns={[
                    { key: "c", label: t("cols.channel"), render: (c) => tr(`channels.${c.channel}`) },
                    { key: "n", label: t("cols.completed"), align: "end", render: (c) => n(c.count) },
                    { key: "p", label: t("cols.share"), align: "end", render: (c) => pct(c.pct) },
                  ]}
                  footer={[t("total"), n(total(data.byChannel)), "100%"]}
                />
              }
            />
            <ChartTableCard
              title={t("tables.statuses")}
              desc={t("statusesHint")}
              chart={data.byStatus.length ? <HorizontalBars data={data.byStatus.map((s) => ({ label: tr(`statuses.${s.status}`), count: s.count, pct: data.kpis.collected ? Math.round((s.count / data.kpis.collected) * 1000) / 10 : null, color: s.status === "COMPLETED" ? BRAND.green : s.status === "IN_PROGRESS" ? BRAND.blue : s.status === "SCREENED_OUT" ? BRAND.yellow : BRAND.grey }))} /> : null}
              table={
                <DataTable
                  rows={data.byStatus}
                  rowKey={(s) => s.status}
                  empty={t("empty")}
                  columns={[
                    { key: "s", label: t("cols.status"), render: (s) => tr(`statuses.${s.status}`) },
                    { key: "n", label: t("cols.count"), align: "end", render: (s) => n(s.count) },
                    { key: "p", label: t("cols.share"), align: "end", render: (s) => pct(data.kpis.collected ? Math.round((s.count / data.kpis.collected) * 1000) / 10 : null) },
                  ]}
                  footer={[t("total"), n(data.kpis.collected), "100%"]}
                />
              }
            />
            <ChartTableCard
              title={t("tables.quality")}
              desc={t("qualityHint")}
              chart={data.byQuality.length ? <HorizontalBars data={data.byQuality.map((s) => ({ label: tr(`quality.${s.status}`), count: s.count, pct: null, color: s.status === "FLAGGED" ? BRAND.yellow : s.status === "REJECTED" ? BRAND.red : BRAND.green }))} showPct={false} /> : null}
              table={
                <DataTable
                  rows={data.byQuality}
                  rowKey={(s) => s.status}
                  empty={t("empty")}
                  columns={[
                    { key: "s", label: t("cols.quality"), render: (s) => tr(`quality.${s.status}`) },
                    { key: "n", label: t("cols.count"), align: "end", render: (s) => n(s.count) },
                  ]}
                  footer={[t("total"), n(total(data.byQuality))]}
                />
              }
            />
          </div>

          {data.byAgent.length > 0 && (
            <ChartTableCard
              title={t("tables.agents")}
              chart={<HorizontalBars data={data.byAgent.slice(0, 15).map((a) => ({ label: a.name, count: a.completed }))} showPct={false} color={BRAND.darkGreen} />}
              table={
                <DataTable
                  rows={data.byAgent}
                  rowKey={(a) => a.id}
                  empty={t("empty")}
                  columns={[
                    { key: "a", label: t("cols.agent"), render: (a) => a.name },
                    { key: "c", label: t("cols.completed"), align: "end", render: (a) => n(a.completed) },
                    { key: "r", label: t("cols.refused"), align: "end", render: (a) => n(a.refused) },
                    { key: "f", label: t("cols.flagged"), align: "end", render: (a) => n(a.flagged) },
                    { key: "t", label: t("cols.avgSeconds"), align: "end", render: (a) => formatDuration(a.avgSeconds) },
                  ]}
                />
              }
            />
          )}
        </div>
      )}
    </>
  );
}
