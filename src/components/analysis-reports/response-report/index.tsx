"use client";

import ExportButton from "@/components/common/export-button";
import { BRAND } from "@/components/charts/palette";
import TrendLines from "@/components/charts/trend-lines";
import ValueColumns from "@/components/charts/value-columns";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ComponentCard from "@/components/common/component-card";
import Filters from "@/components/responses/responses-list/filters";
import { useResponseFilters } from "@/components/responses/responses-list/use-response-filters";
import type { Option } from "@/components/responses/types";
import { Skeleton } from "@/components/ui/skeleton";
import { DownloadIcon } from "@/icons";
import { api, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import ChartTableCard from "../common/chart-table-card";
import DataTable from "../common/data-table";
import BreakdownCard from "./breakdown-card";
import KpiGrid from "./kpi-grid";
import RecentTable from "./recent-table";
import QuestionSummary from "./summary";
import type { ResponseReport as Report } from "./types";

interface ResponseReportProps {
  surveys: Option[];
  regions: Option[];
  agents: Option[];
}

const STATUS_COLOR: Record<string, string> = { COMPLETED: BRAND.green, IN_PROGRESS: BRAND.blue, ABANDONED: BRAND.grey, SCREENED_OUT: BRAND.yellow };
const QUALITY_COLOR: Record<string, string> = { OK: BRAND.green, APPROVED: BRAND.darkGreen, FLAGGED: BRAND.yellow, REJECTED: BRAND.red };

/** Reports › Response report: the Responses filters, with charts and tables. */
export default function ResponseReport({ surveys, regions, agents }: ResponseReportProps) {
  const t = useTranslations("analysisReports.responses");
  const tr = useTranslations("responses");
  const format = useFormatter();
  const can = useCan();
  const params = useSearchParams();
  const { filters, apiFilters, update, clear } = useResponseFilters();
  const query = toQuery(apiFilters);
  const { data, isFetching } = useQuery({
    queryKey: ["response-report", query],
    queryFn: () => api<{ data: Report }>(`/api/responses/report${query}`).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  const n = (v: number) => format.number(v);
  const notGiven = t("notGiven");
  const label = (ns: string) => (key: string | null) => (key == null ? notGiven : tr.has(`${ns}.${key}`) ? tr(`${ns}.${key}`) : key);
  const weekday = (w: number) => format.dateTime(new Date(Date.UTC(2024, 0, 1 + w)), { weekday: "short", timeZone: "UTC" }); // 2024-01-01 is a Monday
  const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const listQs = params.toString();
  const exportable = can("responses.export") && Boolean(filters.surveyId);

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        items={[{ label: t("crumb"), href: "/reports" }]}
        description={t("subtitle")}
        actions={
          exportable && (
            <div className="flex flex-wrap gap-2">
              <ExportButton url={`/api/responses/export${toQuery({ ...apiFilters, format: "xlsx" })}`}>
                <DownloadIcon className="size-4" />
                {t("exportExcel")}
              </ExportButton>
              <ExportButton url={`/api/responses/export${toQuery({ ...apiFilters, format: "csv" })}`}>
                <DownloadIcon className="size-4" />
                {t("exportCsv")}
              </ExportButton>
            </div>
          )
        }
      />
      <ComponentCard className="mb-6" bodyClassName="p-0 sm:p-0">
        <Filters filters={filters} surveys={surveys} regions={regions} agents={agents} onChange={(patch) => update(patch as Record<string, string>)} onClear={clear} />
        <p className="px-4 py-2 text-xs text-gray-500 sm:px-6 dark:text-gray-400">
          {can("responses.export") && !filters.surveyId ? t("exportHint") : t("filtersHint")}
          {isFetching ? ` · ${t("loading")}` : ""}
        </p>
      </ComponentCard>

      {!data ? (
        <div className="grid gap-4 md:grid-cols-4">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>
      ) : (
        <div className="space-y-6">
          <KpiGrid k={data.kpis} />

          <QuestionSummary questions={data.questions} surveyChosen={Boolean(filters.surveyId)} />

          <ChartTableCard
            title={data.overTimeUnit === "week" ? t("perWeek") : t("perDay")}
            desc={t("overTimeHint")}
            chart={data.overTime.length ? <TrendLines data={data.overTime} series={[{ key: "started", name: t("started") }, { key: "completed", name: t("completedSeries") }]} /> : <p className="text-sm text-gray-500">{t("empty")}</p>}
            table={
              <div className="max-h-72 overflow-y-auto custom-scrollbar">
                <DataTable
                  rows={data.overTime.filter((p) => p.started > 0)}
                  rowKey={(p) => p.label}
                  empty={t("empty")}
                  columns={[
                    { key: "d", label: data.overTimeUnit === "week" ? t("cols.week") : t("cols.date"), render: (p) => format.dateTime(new Date(`${p.label}T00:00:00Z`), { dateStyle: "medium", timeZone: "UTC" }) },
                    { key: "s", label: t("started"), align: "end", render: (p) => n(p.started) },
                    { key: "c", label: t("completedSeries"), align: "end", render: (p) => n(p.completed) },
                    { key: "r", label: t("cols.completionRate"), align: "end", render: (p) => `${Math.round((p.completed / p.started) * 1000) / 10}%` },
                  ]}
                  footer={[t("total"), n(data.kpis.total), n(data.kpis.completed), data.kpis.completionRate == null ? "–" : `${data.kpis.completionRate}%`]}
                />
              </div>
            }
          />

          {!filters.surveyId && data.bySurvey.length > 0 && (
            <BreakdownCard
              title={t("bySurvey")}
              column={t("cols.survey")}
              rows={data.bySurvey.map((s) => ({ key: s.id, count: s.count, completed: s.completed, pct: data.kpis.total ? Math.round((s.count / data.kpis.total) * 1000) / 10 : null }))}
              label={(id) => {
                const s = data.bySurvey.find((x) => x.id === id);
                return s ? `${s.code} ${s.title}` : (id ?? notGiven);
              }}
            />
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <BreakdownCard title={t("byStatus")}
              column={t("cols.status")} rows={data.byStatus} label={label("statuses")} colorOf={(k) => STATUS_COLOR[k ?? ""]} />
            <BreakdownCard title={t("byQuality")}
              column={t("cols.quality")} rows={data.byQuality} label={label("quality")} colorOf={(k) => QUALITY_COLOR[k ?? ""]} />
            <BreakdownCard title={t("byChannel")}
              column={t("cols.channel")} rows={data.byChannel} label={label("channels")} color={BRAND.blue} />
            <BreakdownCard title={t("byRegion")}
              column={t("cols.region")} rows={data.byRegion} label={(k) => k ?? notGiven} />
            <BreakdownCard title={t("byCustomerType")}
              column={t("cols.customerType")} rows={data.byCustomerType} label={label("customerTypes")} color={BRAND.blue} />
            <BreakdownCard title={t("byDevice")}
              column={t("cols.device")} rows={data.byDevice} label={label("devices")} color={BRAND.darkGreen} />
            <ChartTableCard
              title={t("durations")}
              desc={t("durationsHint")}
              chart={<ValueColumns data={data.durations.map((d) => ({ label: t(`buckets.${d.key}`), count: d.count, pct: d.pct }))} />}
              table={
                <DataTable
                  rows={data.durations}
                  rowKey={(d) => d.key}
                  empty={t("empty")}
                  columns={[
                    { key: "b", label: t("cols.duration"), render: (d) => t(`buckets.${d.key}`) },
                    { key: "n", label: t("cols.completed"), align: "end", render: (d) => n(d.count) },
                    { key: "p", label: t("cols.share"), align: "end", render: (d) => (d.pct == null ? "–" : `${d.pct}%`) },
                  ]}
                />
              }
            />
            <ChartTableCard
              title={t("byHour")}
              desc={t("byHourHint")}
              chart={<ValueColumns data={data.byHour.map((h) => ({ label: String(h.hour), count: h.count }))} />}
              table={
                <div className="max-h-56 overflow-y-auto custom-scrollbar">
                  <DataTable
                    rows={data.byHour.filter((h) => h.count > 0)}
                    rowKey={(h) => String(h.hour)}
                    empty={t("empty")}
                    columns={[
                      { key: "h", label: t("cols.hour"), render: (h) => `${hour(h.hour)} – ${hour((h.hour + 1) % 24)}` },
                      { key: "n", label: t("cols.responses"), align: "end", render: (h) => n(h.count) },
                    ]}
                  />
                </div>
              }
            />
            <ChartTableCard
              title={t("byWeekday")}
              chart={<ValueColumns data={data.byWeekday.map((w) => ({ label: weekday(w.weekday), count: w.count }))} />}
              table={
                <DataTable
                  rows={data.byWeekday}
                  rowKey={(w) => String(w.weekday)}
                  empty={t("empty")}
                  columns={[
                    { key: "w", label: t("cols.weekday"), render: (w) => weekday(w.weekday) },
                    { key: "n", label: t("cols.responses"), align: "end", render: (w) => n(w.count) },
                  ]}
                />
              }
            />
          </div>

          {data.flags.length > 0 && (
            <BreakdownCard
              title={t("flags")}
              column={t("cols.flag")}
              rows={data.flags.map((f) => ({ key: f.code, count: f.count, completed: f.count, pct: f.pct }))}
              label={(k) => (k && tr.has(`review.flags.${k}`) ? tr(`review.flags.${k}`) : (k ?? notGiven))}
              color={BRAND.yellow}
              overlapping
            />
          )}

          {data.recent && <RecentTable rows={data.recent} listHref={listQs ? `/responses?${listQs}` : "/responses"} />}
        </div>
      )}
    </>
  );
}
