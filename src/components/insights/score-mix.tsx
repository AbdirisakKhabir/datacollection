"use client";

import { useTranslations } from "next-intl";
import Donut from "@/components/charts/donut";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import ComponentCard from "@/components/common/component-card";
import { formatScore, type Insights } from "./types";

/** What the score is made of, as a pie and as bars side by side (promoters / passives / detractors…). */
export default function ScoreMix({ data }: { data: Insights }) {
  const t = useTranslations("insights");
  const target = data.target!;
  const o = data.overall!;
  const c = o.composition;
  if (!c) return null;
  const parts =
    target.metric === "nps"
      ? [
          {
            label: t("score.parts.promoters"),
            pct: c.positive,
            color: BRAND.green,
          },
          {
            label: t("score.parts.passives"),
            pct: c.neutral ?? 0,
            color: BRAND.yellow,
          },
          {
            label: t("score.parts.detractors"),
            pct: c.negative,
            color: BRAND.red,
          },
        ]
      : [
          {
            label:
              target.metric === "csat"
                ? t("score.parts.satisfied")
                : (target.optionLabel ?? ""),
            pct: c.positive,
            color: BRAND.green,
          },
          {
            label:
              target.metric === "csat"
                ? t("score.parts.notSatisfied")
                : t("score.parts.other"),
            pct: c.negative,
            color: BRAND.grey,
          },
        ];
  const rows = parts.map((p) => ({
    label: p.label,
    count: Math.round((p.pct / 100) * o.n),
    pct: p.pct,
    base: o.n,
    color: p.color,
  }));
  return (
    <ComponentCard
      title={t("mix.title")}
      desc={t(target.metric === "nps" ? "mix.descNps" : "mix.desc")}
    >
      <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-5">
        <div className="sm:col-span-2">
          <Donut
            data={rows}
            centerValue={formatScore(target.metric, o.score)}
            centerLabel={target.metric === "nps" ? "NPS" : undefined}
            legend={false}
          />
        </div>
        <div className="sm:col-span-3">
          <HorizontalBars data={rows} />
        </div>
      </div>
    </ComponentCard>
  );
}
