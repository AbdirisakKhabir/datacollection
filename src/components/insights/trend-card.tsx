"use client";

import { useTranslations } from "next-intl";
import ScoreTrend from "@/components/charts/score-trend";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** The score per day or week; unusual points (far from the rest) in red. */
export default function TrendCard({
  trend,
  overall,
  min,
  max,
}: {
  trend: Insights["trend"];
  overall: number;
  min: number;
  max: number;
}) {
  const t = useTranslations("insights.trend");
  const unusual = trend.points.filter((p) => p.unusual).length;
  return (
    <ComponentCard
      title={t(trend.unit === "day" ? "titleDay" : "titleWeek")}
      desc={unusual ? t("unusual", { count: unusual }) : t("desc")}
    >
      {trend.points.filter((p) => p.score != null).length < 2 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("tooFew")}
        </p>
      ) : (
        <ScoreTrend data={trend.points} min={min} max={max} overall={overall} />
      )}
    </ComponentCard>
  );
}
