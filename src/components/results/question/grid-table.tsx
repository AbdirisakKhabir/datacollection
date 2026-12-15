"use client";

import type { QuestionResult } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";

interface GridTableProps {
  grid: NonNullable<QuestionResult["grid"]>;
  /** Tick box grids: a row's percentages can add up to more than 100%. */
  multiple?: boolean;
  /** Shade the cells by percentage (the "chart" view). */
  shaded?: boolean;
}

function shade(pct: number | null) {
  if (pct == null || pct === 0) return "";
  if (pct >= 60) return "bg-brand-500/40 dark:bg-brand-500/50";
  if (pct >= 40) return "bg-brand-500/25 dark:bg-brand-500/35";
  if (pct >= 20) return "bg-brand-500/15 dark:bg-brand-500/20";
  return "bg-brand-500/5 dark:bg-brand-500/10";
}

/** Multiple-choice and tick box grids: one line per row, % of people who answered in each column. */
export default function GridTable({ grid, multiple, shaded }: GridTableProps) {
  const t = useTranslations("results.question");
  const format = useFormatter();
  return (
    <div className="space-y-1">
      <div className="custom-scrollbar relative max-w-full overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <th className="py-2 pe-4 text-start font-medium">{t("row")}</th>
              {grid.columns.map((c) => (
                <th key={c.key} className="px-3 py-2 text-end font-medium whitespace-nowrap">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {grid.rows.map((r) => (
              <tr key={r.key}>
                <td className="py-1.5 pe-4 text-gray-700 dark:text-gray-300">{r.label}</td>
                {r.pcts.map((p, i) => (
                  <td
                    key={grid.columns[i].key}
                    title={format.number(r.counts[i])}
                    className={cn("px-3 py-1.5 text-end text-gray-800 tabular-nums dark:text-white/90", shaded && shade(p))}
                  >
                    {p == null ? "–" : `${p.toFixed(1)}%`}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {multiple && <p className="text-xs text-gray-500 dark:text-gray-400">{t("multiNote")}</p>}
    </div>
  );
}
