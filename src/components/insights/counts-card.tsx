"use client";

import { useTranslations } from "next-intl";
import TrendLine from "@/components/charts/trend-line";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** Completed responses per day or week. */
export default function CountsCard({ counts }: { counts: Insights["counts"] }) {
  const t = useTranslations("insights.counts");
  return (
    <ComponentCard title={t(counts.unit === "day" ? "titleDay" : "titleWeek")}>
      {counts.points.length < 2 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("tooFew")}
        </p>
      ) : (
        <TrendLine data={counts.points} />
      )}
    </ComponentCard>
  );
}
