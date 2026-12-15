"use client";

import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND, NPS_GROUP_COLOR, npsValueColor } from "@/components/charts/palette";
import ShareBar from "@/components/charts/share-bar";
import ValueColumns from "@/components/charts/value-columns";
import type { QuestionResult } from "@/lib/analytics-types";
import { useTranslations } from "next-intl";
import GridTable from "./grid-table";

interface QuestionChartProps {
  q: QuestionResult;
  sortByCount?: boolean;
}

/** The chart for one question type (spec §5.2 table). */
export default function QuestionChart({ q, sortByCount }: QuestionChartProps) {
  const t = useTranslations("results.question");
  const base = q.answered;

  switch (q.type) {
    case "SINGLE_CHOICE":
    case "DROPDOWN":
    case "MULTIPLE_CHOICE": {
      const options = [...(q.options ?? [])];
      if (sortByCount) options.sort((a, b) => b.count - a.count);
      return (
        <div>
          <HorizontalBars data={options.map((o) => ({ label: o.label, count: o.count, pct: o.pct, base }))} />
          {q.type === "MULTIPLE_CHOICE" && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("multiNote")}</p>}
        </div>
      );
    }
    case "YES_NO": {
      const [yes, no] = q.options ?? [];
      return (
        <ShareBar
          segments={[
            { label: yes?.label ?? "", pct: yes?.pct ?? null, color: BRAND.green },
            { label: no?.label ?? "", pct: no?.pct ?? null, color: BRAND.blue },
          ]}
        />
      );
    }
    case "RATING":
      return <ValueColumns data={(q.distribution ?? []).map((d) => ({ label: String(d.value), count: d.count, pct: d.pct, base, color: d.value >= 4 ? BRAND.green : d.value === 3 ? BRAND.grey : BRAND.blue }))} />;
    case "NPS":
      return (
        <div className="space-y-4">
          <ValueColumns data={(q.distribution ?? []).map((d) => ({ label: String(d.value), count: d.count, pct: d.pct, base, color: npsValueColor(d.value) }))} />
          {q.nps && (
            <ShareBar
              segments={[
                { label: t("detractors"), pct: q.nps.detractorsPct, color: NPS_GROUP_COLOR.detractors },
                { label: t("passives"), pct: q.nps.passivesPct, color: NPS_GROUP_COLOR.passives },
                { label: t("promoters"), pct: q.nps.promotersPct, color: NPS_GROUP_COLOR.promoters },
              ]}
            />
          )}
        </div>
      );
    case "LINEAR_SCALE":
      return <ValueColumns data={(q.distribution ?? []).map((d) => ({ label: String(d.value), count: d.count, pct: d.pct, base, color: BRAND.blue }))} />;
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      return q.grid ? <GridTable grid={q.grid} multiple={q.type === "CHECKBOX_GRID"} shaded /> : null;
    case "NUMBER":
      return <ValueColumns data={(q.histogram ?? []).map((b) => ({ label: b.from === b.to ? String(b.from) : `${b.from}–${b.to}`, count: b.count, base }))} />;
    default:
      return null;
  }
}
