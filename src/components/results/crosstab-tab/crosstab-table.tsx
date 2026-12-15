"use client";

import type { CrosstabResult } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";

export type ValueMode = "count" | "row" | "column";
const SMALL = 30;

/** The value shown in one cell for a mode; null when the base is 0. */
export function cellValue(x: CrosstabResult, r: number, c: number, mode: ValueMode): number | null {
  const n = x.counts[r][c];
  if (mode === "count") return n;
  const base = mode === "row" ? x.rowTotals[r] : x.columnTotals[c];
  return base ? Math.round((n / base) * 1000) / 10 : null;
}

export default function CrosstabTable({ x, mode }: { x: CrosstabResult; mode: ValueMode }) {
  const t = useTranslations("results.crosstab");
  const format = useFormatter();
  const show = (v: number | null) => (v == null ? "–" : mode === "count" ? format.number(v) : `${v.toFixed(1)}%`);
  const smallColumn = (c: number) => x.columnTotals[c] < SMALL;
  const grandPct = (n: number) => (x.total ? Math.round((n / x.total) * 1000) / 10 : null);

  return (
    <div className="max-w-full relative overflow-x-auto custom-scrollbar">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            <th className="py-2 pe-4 text-start font-medium">{x.rowText}</th>
            {x.columns.map((c, i) => (
              <th key={c.key} className={cn("px-3 py-2 text-end font-medium whitespace-nowrap", smallColumn(i) && "text-gray-400")}>
                {c.label}
                {smallColumn(i) && <span aria-hidden> *</span>}
              </th>
            ))}
            <th className="ps-3 py-2 text-end font-semibold whitespace-nowrap">{t("total")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {x.rows.map((row, r) => (
            <tr key={row.key}>
              <td className="py-2 pe-4 text-gray-700 dark:text-gray-300">{row.label}</td>
              {x.columns.map((c, ci) => (
                <td key={c.key} className={cn("px-3 py-2 text-end tabular-nums", smallColumn(ci) ? "text-gray-400" : "text-gray-800 dark:text-white/90")}>
                  {show(cellValue(x, r, ci, mode))}
                </td>
              ))}
              <td className="ps-3 py-2 text-end font-medium tabular-nums text-gray-800 dark:text-white/90">
                {mode === "count" ? format.number(x.rowTotals[r]) : mode === "row" ? "100.0%" : show(grandPct(x.rowTotals[r]))}
              </td>
            </tr>
          ))}
          <tr className="border-t-2 border-gray-200 font-medium dark:border-gray-700">
            <td className="py-2 pe-4 text-gray-800 dark:text-white/90">{x.multi ? t("respondents") : t("total")}</td>
            {x.columns.map((c, ci) => (
              <td key={c.key} className="px-3 py-2 text-end tabular-nums text-gray-800 dark:text-white/90">
                {mode === "column" ? "100.0%" : mode === "row" ? show(grandPct(x.columnTotals[ci])) : format.number(x.columnTotals[ci])}
              </td>
            ))}
            <td className="ps-3 py-2 text-end tabular-nums text-gray-800 dark:text-white/90">{format.number(x.total)}</td>
          </tr>
          {x.scoreRow && (
            <tr className="bg-gray-50 dark:bg-white/3">
              <td className="py-2 pe-4 font-medium text-gray-800 dark:text-white/90">{x.scoreRow.label}</td>
              {x.scoreRow.values.map((v, ci) => (
                <td key={ci} className="px-3 py-2 text-end font-medium tabular-nums text-gray-800 dark:text-white/90">
                  {v == null ? "–" : x.scoreRow!.label === "NPS" && v > 0 ? `+${v}` : v}
                </td>
              ))}
              <td />
            </tr>
          )}
        </tbody>
      </table>
      {x.columns.some((_, i) => smallColumn(i)) && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("smallBase")}</p>}
      {x.multi && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("multiNote")}</p>}
    </div>
  );
}
