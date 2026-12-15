"use client";

import { useTranslations } from "next-intl";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** The most used words in text answers (when there is no score to split them by). */
export default function TopWordsCard({
  words,
}: {
  words: Insights["topWords"];
}) {
  const t = useTranslations("insights.topWords");
  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      <HorizontalBars
        showPct={false}
        color={BRAND.blue}
        data={words
          .slice(0, 12)
          .map((w) => ({ label: w.word, count: w.count }))}
      />
    </ComponentCard>
  );
}
