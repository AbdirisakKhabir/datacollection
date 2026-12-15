"use client";

import ComponentCard from "@/components/common/component-card";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import TrendLine from "@/components/charts/trend-line";
import SummaryTile from "@/components/responses/summary/summary-tile";
import { formatDuration } from "@/components/responses/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { AlertTriangleIcon } from "@/icons";
import type { SummaryResult } from "@/lib/analytics-types";
import { useFormatter, useTranslations } from "next-intl";
import type { ResultsMeta } from "../types";
import ScoreCard from "./score-card";

interface SummaryTabProps {
  meta: ResultsMeta;
  data: SummaryResult | undefined;
  npsKey?: string;
  csatKey?: string;
  onPick: (patch: { npsKey?: string; csatKey?: string }) => void;
}

export default function SummaryTab({ meta, data, npsKey, csatKey, onPick }: SummaryTabProps) {
  const t = useTranslations("results.summary");
  const ts = useTranslations("share.sources");
  const tc = useTranslations("responses.channels");
  const format = useFormatter();
  if (!data) return <div className="grid gap-4 md:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;
  const n = (v: number) => format.number(v);
  const sourceLabel = (s: string) => (ts.has(s) ? ts(s) : tc.has(s) ? tc(s) : s);
  const quotaTarget = data.quotas.reduce((a, q) => a + q.target, 0);
  const quotaDone = data.quotas.reduce((a, q) => a + Math.min(q.achieved, q.target), 0);

  return (
    <div className="space-y-6">
      {data.flagged > 0 && meta.canViewQuality && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          <AlertTriangleIcon className="size-4" />
          {t("flaggedNote", { count: data.flagged })}
          <Link href={`/data-quality?surveyId=${meta.surveyId}`} className="font-medium underline">
            {t("review")}
          </Link>
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <SummaryTile label={t("completed")} value={n(data.completed)} hint={data.responseLimit ? t("ofLimit", { limit: n(data.responseLimit) }) : undefined} />
        <SummaryTile label={t("completionRate")} value={data.completionRate == null ? "–" : `${data.completionRate}%`} hint={t("started", { count: n(data.started) })} />
        <SummaryTile label={t("medianTime")} value={formatDuration(data.medianSeconds)} />
        <SummaryTile label={t("flagged")} value={n(data.flagged)} tone={data.flagged ? "warning" : "default"} />
        <SummaryTile label={t("quotas")} value={quotaTarget ? `${Math.round((quotaDone / quotaTarget) * 100)}%` : "–"} hint={quotaTarget ? t("quotaOf", { done: n(quotaDone), target: n(quotaTarget) }) : t("noQuotas")} />
      </div>

      {(data.nps || data.csat) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {data.nps && (
            <ScoreCard
              kind="nps"
              value={data.nps.score}
              n={data.nps.n}
              detail={t("npsDetail", { promoters: data.nps.promotersPct, detractors: data.nps.detractorsPct })}
              questions={data.npsQuestions}
              selected={npsKey}
              onSelect={(k) => onPick({ npsKey: k })}
            />
          )}
          {data.csat && (
            <ScoreCard
              kind="csat"
              value={data.csat.value}
              n={data.csat.n}
              detail={data.csat.average != null ? t("average", { average: data.csat.average }) : undefined}
              questions={data.csatQuestions}
              selected={csatKey}
              onSelect={(k) => onPick({ csatKey: k })}
            />
          )}
        </div>
      )}

      {data.findings.length > 0 && (
        <ComponentCard title={t("findings")} desc={t("findingsDesc")}>
          <ul className="list-disc space-y-1.5 ps-5 text-sm text-gray-700 dark:text-gray-300">
            {data.findings.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </ComponentCard>
      )}

      <ComponentCard title={t(data.overTimeUnit === "week" ? "overTimeWeekly" : "overTime")}>
        <TrendLine data={data.overTime} />
      </ComponentCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("byRegion")}>
          {data.byRegion.length ? <HorizontalBars data={data.byRegion.map((r) => ({ label: r.label === "—" ? t("notGiven") : r.label, count: r.count, pct: data.completed ? Math.round((r.count / data.completed) * 1000) / 10 : null, base: data.completed }))} /> : <p className="text-sm text-gray-500">{t("none")}</p>}
        </ComponentCard>
        <ComponentCard title={t("bySource")}>
          {data.bySource.length ? <HorizontalBars color={BRAND.blue} data={data.bySource.map((r) => ({ label: sourceLabel(r.label), count: r.count, pct: data.completed ? Math.round((r.count / data.completed) * 1000) / 10 : null, base: data.completed }))} /> : <p className="text-sm text-gray-500">{t("none")}</p>}
        </ComponentCard>
      </div>
    </div>
  );
}
