"use client";

import { formatDuration } from "@/components/responses/status-badge";
import SummaryTile from "@/components/responses/summary/summary-tile";
import { useFormatter, useTranslations } from "next-intl";
import type { ResponseReport } from "./types";

/** Headline numbers for the filtered responses. */
export default function KpiGrid({ k }: { k: ResponseReport["kpis"] }) {
  const t = useTranslations("analysisReports.responses.kpis");
  const format = useFormatter();
  const n = (v: number) => format.number(v);
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <SummaryTile label={t("total")} value={n(k.total)} hint={t("totalHint")} />
      <SummaryTile label={t("completed")} value={n(k.completed)} />
      <SummaryTile label={t("completionRate")} value={k.completionRate == null ? "–" : `${k.completionRate}%`} />
      <SummaryTile label={t("inProgress")} value={n(k.inProgress)} />
      <SummaryTile label={t("abandoned")} value={n(k.abandoned)} hint={t("screenedOut", { count: n(k.screenedOut) })} />
      <SummaryTile label={t("medianTime")} value={formatDuration(k.medianSeconds)} hint={k.avgSeconds != null ? t("average", { time: formatDuration(k.avgSeconds) }) : undefined} />
      <SummaryTile label={t("flagged")} value={n(k.flagged)} tone={k.flagged ? "warning" : "default"} />
      <SummaryTile label={t("rejected")} value={n(k.rejected)} />
    </div>
  );
}
