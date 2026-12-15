"use client";

import { formatDuration } from "@/components/responses/status-badge";
import SummaryTile from "@/components/responses/summary/summary-tile";
import { useFormatter, useTranslations } from "next-intl";
import type { PrimaryAnalysis } from "./types";

/** The headline numbers of the period. */
export default function KpiGrid({ k }: { k: PrimaryAnalysis["kpis"] }) {
  const t = useTranslations("analysisReports.primary.kpis");
  const format = useFormatter();
  const n = (v: number) => format.number(v);
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <SummaryTile label={t("collected")} value={n(k.collected)} hint={t("collectedHint")} />
      <SummaryTile label={t("completed")} value={n(k.completed)} hint={t("completedHint")} />
      <SummaryTile label={t("completionRate")} value={k.completionRate == null ? "–" : `${k.completionRate}%`} hint={t("partial", { inProgress: n(k.inProgress), abandoned: n(k.abandoned) })} />
      <SummaryTile label={t("medianSeconds")} value={formatDuration(k.medianSeconds)} />
      <SummaryTile label={t("flagged")} value={n(k.flagged)} tone={k.flagged ? "warning" : "default"} hint={t("rejectedHint", { count: n(k.rejected) })} />
      <SummaryTile label={t("refused")} value={n(k.refused)} />
      <SummaryTile label={t("surveys")} value={n(k.surveys)} />
      <SummaryTile label={t("agents")} value={n(k.agents)} />
    </div>
  );
}
