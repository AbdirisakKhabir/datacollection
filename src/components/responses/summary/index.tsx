"use client";

import ComponentCard from "@/components/common/component-card";
import { api, toQuery } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { formatDuration } from "../status-badge";
import type { ResponseSummary as Summary } from "../types";
import PerDayChart from "./per-day-chart";
import SummaryTile from "./summary-tile";

interface ResponseSummaryProps {
  surveyId?: string;
  initial: Summary;
  /** Quota progress shown next to the totals. */
  quotas?: { region: string; target: number; achieved: number }[];
  responseLimit?: number | null;
}

/** Totals and the per-day chart; refreshes every 30 seconds. */
export default function ResponseSummary({ surveyId, initial, quotas = [], responseLimit }: ResponseSummaryProps) {
  const t = useTranslations("responses.summary");
  const format = useFormatter();
  const { data = initial } = useQuery({
    queryKey: ["responses-summary", surveyId ?? "all"],
    queryFn: () => api<{ data: Summary }>(`/api/responses/summary${toQuery({ surveyId })}`).then((r) => r.data),
    initialData: initial,
    refetchInterval: 30_000,
  });
  const n = (v: number) => format.number(v);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <SummaryTile label={t("completed")} value={n(data.completed)} hint={responseLimit ? t("ofLimit", { limit: n(responseLimit) }) : undefined} />
        <SummaryTile label={t("started")} value={n(data.started)} hint={t("inProgress", { count: data.inProgress })} />
        <SummaryTile label={t("completionRate")} value={`${data.completionRate}%`} hint={t("abandoned", { count: data.abandoned })} />
        <SummaryTile label={t("avgTime")} value={formatDuration(data.avgDurationSeconds)} />
        <SummaryTile label={t("flagged")} value={n(data.flagged)} tone={data.flagged ? "warning" : "default"} hint={t("rejected", { count: data.rejected })} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <ComponentCard title={t("perDay")} desc={t("perDayDesc")} className="xl:col-span-2">
          <PerDayChart data={data.perDay} />
        </ComponentCard>
        <ComponentCard title={t("quotas")}>
          {quotas.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("noQuotas")}</p>
          ) : (
            <ul className="space-y-4">
              {quotas.map((q) => {
                const pct = Math.min(100, Math.round((q.achieved / q.target) * 100));
                return (
                  <li key={q.region}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-gray-700 dark:text-gray-300">{q.region}</span>
                      <span className="text-gray-500 dark:text-gray-400">
                        {n(q.achieved)} / {n(q.target)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={q.region}>
                      <div className={pct >= 100 ? "h-2 rounded-full bg-green-500" : "h-2 rounded-full bg-brand-500"} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ComponentCard>
      </div>
    </div>
  );
}
