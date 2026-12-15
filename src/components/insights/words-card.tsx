"use client";

import { useTranslations } from "next-intl";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** Words low scorers use more than high scorers (red), and the other way round (green). */
export default function WordsCard({
  text,
  nps,
}: {
  text: NonNullable<Insights["text"]>;
  nps: boolean;
}) {
  const t = useTranslations("insights.words");
  const chart = (
    items: { word: string; low: number; high: number }[],
    tone: "low" | "high",
  ) =>
    items.length ? (
      <HorizontalBars
        showPct={false}
        color={tone === "low" ? BRAND.red : BRAND.green}
        data={items.map((w) => ({
          label: w.word,
          count: tone === "low" ? w.low : w.high,
        }))}
      />
    ) : (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {t("noneDistinct")}
      </p>
    );
  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
            {t(nps ? "lowNps" : "lowCsat")}
          </p>
          {chart(text.low, "low")}
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
            {t(nps ? "highNps" : "highCsat")}
          </p>
          {chart(text.high, "high")}
        </div>
      </div>
    </ComponentCard>
  );
}
