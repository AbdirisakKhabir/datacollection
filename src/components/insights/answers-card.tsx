"use client";

import { useTranslations } from "next-intl";
import Donut from "@/components/charts/donut";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { categoryColors } from "@/components/charts/palette";
import ValueColumns from "@/components/charts/value-columns";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

const NUMBER_TYPES = ["NUMBER", "RATING", "NPS", "LINEAR_SCALE"];

/** Every question: choices as a pie and bars side by side (same colours), numbers as columns. */
export default function AnswersCard({
  answers,
}: {
  answers: Insights["answers"];
}) {
  const t = useTranslations("insights.answers");
  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      {answers.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("none")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
          {answers.map((a) => {
            const shown = a.distribution.slice(0, 8);
            const colors = categoryColors(shown.length);
            const rows = shown.map((d, i) => ({
              label: d.label,
              count: d.count,
              pct: d.share,
              base: a.n,
              color: colors[i],
            }));
            const numeric = NUMBER_TYPES.includes(a.type);
            return (
              <figure
                key={a.key}
                className="min-w-0 rounded-2xl border border-gray-100 p-4 dark:border-gray-800"
              >
                <figcaption className="mb-3">
                  <p className="text-sm font-medium text-gray-800 dark:text-white/90">
                    {a.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {a.mean != null
                      ? t("averageOf", {
                          value: a.mean,
                          n: a.n.toLocaleString(),
                        })
                      : a.top
                        ? t("topOf", {
                            option: a.top.label,
                            share: Math.round(a.top.share),
                            n: a.n.toLocaleString(),
                          })
                        : t("answeredBy", { n: a.n.toLocaleString() })}
                  </p>
                </figcaption>
                {numeric ? (
                  <ValueColumns
                    height={190}
                    data={rows.map((r) => ({
                      label: r.label,
                      count: r.count,
                      pct: r.pct,
                      base: r.base,
                    }))}
                  />
                ) : (
                  <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-5">
                    <div className="sm:col-span-2">
                      <Donut
                        data={rows}
                        height={170}
                        centerValue={
                          a.top ? `${Math.round(a.top.share)}%` : undefined
                        }
                        centerLabel={a.top?.label}
                        legend={false}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <HorizontalBars data={rows} />
                    </div>
                  </div>
                )}
              </figure>
            );
          })}
        </div>
      )}
    </ComponentCard>
  );
}
