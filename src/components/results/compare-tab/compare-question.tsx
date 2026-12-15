"use client";

import ComponentCard from "@/components/common/component-card";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import type { QuestionResult } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { tableRows } from "../question/question-table";
import ScoreBadge from "../question/score-badge";

const SMALL = 30;

function Diff({ a, b, small }: { a: number | null | undefined; b: number | null | undefined; small: boolean }) {
  const t = useTranslations("results.compare");
  if (a == null || b == null) return <span className="text-gray-400">–</span>;
  const d = Math.round((b - a) * 10) / 10;
  return (
    <span className={cn("tabular-nums", small ? "text-gray-400" : d > 0 ? "text-green-600 dark:text-green-500" : d < 0 ? "text-red-600 dark:text-red-500" : "text-gray-500")}>
      {d > 0 ? "▲" : d < 0 ? "▼" : "="} {t("points", { n: Math.abs(d) })}
    </span>
  );
}

/** One question for both groups side by side, with differences in points. */
export default function CompareQuestion({ a, b, labelA, labelB }: { a: QuestionResult; b: QuestionResult; labelA: string; labelB: string }) {
  const t = useTranslations("results.compare");
  const small = a.answered < SMALL || b.answered < SMALL;
  const rowsA = tableRows(a);
  const rowsB = tableRows(b);
  if (a.type === "NUMBER") {
    return (
      <ComponentCard title={`${a.no}. ${a.text}`} desc={small ? t("smallSample") : t("bases", { a: a.answered, b: b.answered })}>
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <p className="text-gray-700 dark:text-gray-300">{t("averages", { a: a.average ?? "–", b: b.average ?? "–" })}</p>
          <Diff a={a.average} b={b.average} small={small} />
        </div>
      </ComponentCard>
    );
  }
  const score = a.type === "NPS" ? ([a.nps?.score, b.nps?.score, "nps"] as const) : a.type === "RATING" ? ([a.csat, b.csat, "csat"] as const) : null;

  return (
    <ComponentCard title={`${a.no}. ${a.text}`} desc={small ? t("smallSample") : t("bases", { a: a.answered, b: b.answered })}>
      <div className="space-y-5">
        {score && (
          <div className="flex flex-wrap items-center gap-6">
            <div className="text-sm">
              <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">{labelA}</p>
              <ScoreBadge kind={score[2]} value={score[0]} size="lg" />
            </div>
            <div className="text-sm">
              <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">{labelB}</p>
              <ScoreBadge kind={score[2]} value={score[1]} size="lg" />
            </div>
            <Diff a={score[0]} b={score[1]} small={small} />
            {a.type === "RATING" && (
              <p className="text-sm text-gray-600 dark:text-gray-400">{t("averages", { a: a.average ?? "–", b: b.average ?? "–" })}</p>
            )}
          </div>
        )}
        {(a.type === "SINGLE_CHOICE" || a.type === "MULTIPLE_CHOICE" || a.type === "DROPDOWN" || a.type === "YES_NO") && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">{labelA}</p>
              <HorizontalBars data={rowsA.map((r) => ({ label: r.label, count: r.count, pct: r.pct, base: a.answered }))} />
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-gray-500 dark:text-gray-400">{labelB}</p>
              <HorizontalBars color={BRAND.blue} data={rowsB.map((r) => ({ label: r.label, count: r.count, pct: r.pct, base: b.answered }))} />
            </div>
          </div>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <th className="py-2 text-start font-medium">{t("option")}</th>
              <th className="py-2 text-end font-medium">{labelA}</th>
              <th className="py-2 text-end font-medium">{labelB}</th>
              <th className="py-2 text-end font-medium">{t("difference")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {rowsA.map((r, i) => (
              <tr key={r.label}>
                <td className="py-1.5 text-gray-700 dark:text-gray-300">{r.label}</td>
                <td className="py-1.5 text-end tabular-nums">{r.pct == null ? "–" : `${r.pct}%`}</td>
                <td className="py-1.5 text-end tabular-nums">{rowsB[i]?.pct == null ? "–" : `${rowsB[i].pct}%`}</td>
                <td className="py-1.5 text-end">
                  <Diff a={r.pct} b={rowsB[i]?.pct} small={small} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ComponentCard>
  );
}
