"use client";

import { formatDuration } from "@/components/responses/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";
import type { Overview } from "./types";

function Change({ value, unit, days, invert }: { value: number | null; unit: "%" | "pts"; days: number | null; invert?: boolean }) {
  const t = useTranslations("dashboard.analytics");
  if (value == null || days == null) return <p className="mt-1 text-xs text-gray-400">{t("noComparison")}</p>;
  const good = invert ? value < 0 : value > 0;
  return (
    <p className={cn("mt-1 text-xs", value === 0 ? "text-gray-500" : good ? "text-green-600 dark:text-green-500" : "text-red-600 dark:text-red-500")}>
      {value > 0 ? "▲" : value < 0 ? "▼" : "="} {Math.abs(value)}
      {unit === "%" ? "%" : ` ${t("points")}`} {t("vsPrevious", { days })}
    </p>
  );
}

function Card({ label, value, children, href }: { label: string; value: string; children?: React.ReactNode; href?: string }) {
  const body = (
    <div className="h-full rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
      <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-2 text-heading-six font-semibold text-gray-800 dark:text-white/90">{value}</p>
      {children}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full hover:opacity-90">
      {body}
    </Link>
  ) : (
    body
  );
}

/** KPI cards with the change from the previous period (spec §4.2). */
export default function KpiCards({ data, showFlagged }: { data: Overview | undefined; showFlagged: boolean }) {
  const t = useTranslations("dashboard.analytics");
  const format = useFormatter();
  if (!data) return <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>;
  return (
    <div className={cn("grid grid-cols-2 gap-4", showFlagged ? "lg:grid-cols-5" : "lg:grid-cols-4")}>
      <Card label={t("liveSurveys")} value={format.number(data.liveSurveys)} href="/surveys?status=LIVE" />
      <Card label={t("completed")} value={format.number(data.completed)}>
        <Change value={data.completedChange} unit="%" days={data.days} />
      </Card>
      <Card label={t("completionRate")} value={data.completionRate == null ? "–" : `${data.completionRate}%`}>
        <Change value={data.completionRateChange} unit="pts" days={data.days} />
      </Card>
      <Card label={t("medianTime")} value={formatDuration(data.medianSeconds)}>
        <Change value={data.medianChange} unit="%" days={data.days} invert />
      </Card>
      {showFlagged && (
        <Card label={t("flagged")} value={format.number(data.flagged)} href="/data-quality">
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("flaggedHint")}</p>
        </Card>
      )}
    </div>
  );
}
