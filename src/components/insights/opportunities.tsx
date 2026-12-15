"use client";

import { useTranslations } from "next-intl";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** Answers that pull the score down the most (share × gap): where to act first. */
export default function Opportunities({
  items,
  nps,
  metric,
}: {
  items: Insights["opportunities"];
  nps: boolean;
  metric: string;
}) {
  const t = useTranslations("insights.opportunities");
  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      {items.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("none")}</p>
      ) : (
        <>
          <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
            {t("chartLabel")}
          </p>
          <HorizontalBars
            showPct={false}
            color={BRAND.red}
            data={items.map((o) => ({
              label: `${o.option}`.slice(0, 30),
              count: Math.max(1, Math.round(o.gain)),
            }))}
          />
          <ol className="mt-4 space-y-3">
            {items.map((o, i) => (
              <li
                key={`${o.questionKey}-${o.optionKey}`}
                className="flex gap-3"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-red-50 text-sm font-semibold text-red-600 dark:bg-red-500/10 dark:text-red-400">
                  {i + 1}
                </span>
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-gray-800 dark:text-white/90">
                    “{o.option}”{" "}
                    <span className="font-normal text-gray-500 dark:text-gray-400">
                      · {o.question}
                    </span>
                  </p>
                  <p className="text-gray-600 dark:text-gray-400">
                    {t(
                      nps
                        ? "lineNps"
                        : metric === "mean"
                          ? "lineMean"
                          : "lineCsat",
                      {
                        share: Math.round(o.share),
                        score: Math.round(o.score * 10) / 10,
                        gain: Math.round(o.gain * 10) / 10,
                      },
                    )}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </ComponentCard>
  );
}
