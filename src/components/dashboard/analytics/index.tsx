"use client";

import ComponentCard from "@/components/common/component-card";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import TrendLine from "@/components/charts/trend-line";
import RegionMap from "@/components/common/region-map";
import type { FeatureCollection } from "geojson";
import { Skeleton } from "@/components/ui/skeleton";
import { usePathname, useRouter } from "@/i18n/navigation";
import { api, toQuery } from "@/lib/api-client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import DashboardFilters, { type DashFilters } from "./filters";
import KpiCards from "./kpi-cards";
import LiveSurveys from "./live-surveys";
import type { Charts, Overview, Surveys } from "./types";

interface AnalyticsDashboardProps {
  categories: { id: string; name: string }[];
  regions: { id: string; name: string }[];
  canViewQuality: boolean;
  canViewResults: boolean;
  /** Uploaded region map (Administration › Regions) and region name → code. */
  regionMap?: { geo: FeatureCollection; codes: Record<string, string> } | null;
}

/**
 * Live numbers across all surveys (spec §4). Each part loads on its own,
 * so a slow card doesn't hold up the others; everything refreshes every 60 s.
 */
export default function AnalyticsDashboard({ categories, regions, canViewQuality, canViewResults, regionMap }: AnalyticsDashboardProps) {
  const t = useTranslations("dashboard.analytics");
  const ts = useTranslations("share.sources");
  const tc = useTranslations("responses.channels");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const f: DashFilters = { range: params.get("range") ?? "last30", from: params.get("from") ?? "", to: params.get("to") ?? "", categoryId: params.get("categoryId") ?? "", regionId: params.get("regionId") ?? "" };
  const q = toQuery({ ...f });
  const update = (patch: Partial<DashFilters>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v && !(k === "range" && v === "last30")) next.set(k, v);
      else next.delete(k);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const opts = { placeholderData: keepPreviousData, refetchInterval: 60_000 } as const;
  const overview = useQuery({ queryKey: ["dash-overview", q], queryFn: () => api<{ data: Overview }>(`/api/dashboard/overview${q}`).then((r) => r.data), ...opts });
  const charts = useQuery({ queryKey: ["dash-charts", q], queryFn: () => api<{ data: Charts }>(`/api/dashboard/charts${q}`).then((r) => r.data), ...opts });
  const surveys = useQuery({ queryKey: ["dash-surveys", q], queryFn: () => api<{ data: Surveys }>(`/api/dashboard/live-surveys${q}`).then((r) => r.data), ...opts });
  const source = (s: string) => (ts.has(s) ? ts(s) : tc.has(s) ? tc(s) : s);
  const total = charts.data?.byRegion.reduce((a, r) => a + r.count, 0) ?? 0;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{t("title")}</h2>
        <DashboardFilters value={f} categories={categories} regions={regions} onChange={update} />
      </div>
      <KpiCards data={overview.data} showFlagged={canViewQuality} />
      {!charts.data ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <>
          <ComponentCard title={t(charts.data.overTimeUnit === "week" ? "overTimeWeekly" : "overTime")}>
            <TrendLine data={charts.data.overTime} />
          </ComponentCard>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <ComponentCard title={t("byRegion")}>
              {regionMap && charts.data.byRegion.length > 0 && (
                <div className="mb-4">
                  <RegionMap
                    geo={regionMap.geo}
                    height="16rem"
                    values={Object.fromEntries(charts.data.byRegion.filter((r) => regionMap.codes[r.label]).map((r) => [regionMap.codes[r.label], r.count]))}
                    names={Object.fromEntries(Object.entries(regionMap.codes).map(([name, code]) => [code, name]))}
                  />
                </div>
              )}
              {charts.data.byRegion.length ? (
                <HorizontalBars data={charts.data.byRegion.map((r) => ({ label: r.label === "—" ? t("notGiven") : r.label, count: r.count, pct: total ? Math.round((r.count / total) * 1000) / 10 : null, base: total }))} />
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("noResponses")}</p>
              )}
            </ComponentCard>
            <ComponentCard title={t("bySource")}>
              {charts.data.bySource.length ? (
                <HorizontalBars color={BRAND.blue} data={charts.data.bySource.map((r) => ({ label: source(r.label), count: r.count, pct: total ? Math.round((r.count / total) * 1000) / 10 : null, base: total }))} />
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400">{t("noResponses")}</p>
              )}
            </ComponentCard>
          </div>
        </>
      )}
      {!surveys.data ? <Skeleton className="h-60 rounded-2xl" /> : <LiveSurveys data={surveys.data} canViewResults={canViewResults} />}
    </section>
  );
}
