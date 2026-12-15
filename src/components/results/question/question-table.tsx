"use client";

import type { QuestionResult } from "@/lib/analytics-types";
import { resultRows } from "@/lib/result-rows";
import { useFormatter, useTranslations } from "next-intl";
import GridTable from "./grid-table";

export { resultRows as tableRows };

/** Option · count · % (one decimal; "–" when there are no answers). */
export default function QuestionTable({ q }: { q: QuestionResult }) {
  const t = useTranslations("results.question");
  const format = useFormatter();
  if (q.grid) return <GridTable grid={q.grid} multiple={q.type === "CHECKBOX_GRID"} />;
  const rows = resultRows(q);
  if (!rows.length) return null;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
          <th className="py-2 text-start font-medium">{q.type === "NUMBER" || q.type === "LINEAR_SCALE" ? t("value") : t("option")}</th>
          <th className="py-2 text-end font-medium">{t("count")}</th>
          <th className="py-2 text-end font-medium">%</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.map((r) => (
          <tr key={r.label}>
            <td className="py-1.5 text-gray-700 dark:text-gray-300">{r.label}</td>
            <td className="py-1.5 text-end text-gray-800 tabular-nums dark:text-white/90">{format.number(r.count)}</td>
            <td className="py-1.5 text-end text-gray-600 tabular-nums dark:text-gray-400">{r.pct == null ? "–" : `${r.pct.toFixed(1)}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
