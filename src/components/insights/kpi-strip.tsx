"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/utils";
import { formatScore, signed, type Insights } from "./types";

interface TileProps {
  label: string;
  value: string;
  hint?: string;
  hintTone?: "good" | "bad" | "neutral";
}

function Tile({ label, value, hint, hintTone = "neutral" }: TileProps) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-white/3">
      <p className="truncate text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="mt-1 text-xl font-bold text-gray-800 dark:text-white/90">{value}</p>
      {hint && (
        <p className={cn("mt-0.5 truncate text-xs", hintTone === "good" ? "text-green-600 dark:text-green-500" : hintTone === "bad" ? "text-red-600 dark:text-red-400" : "text-gray-500 dark:text-gray-400")}>{hint}</p>
      )}
    </div>
  );
}

/** The score, how many responses, how many questions, how clean. */
export default function KpiStrip({ data }: { data: Insights }) {
  const t = useTranslations("insights");
  const target = data.target;
  const o = data.overall;
  const prev = data.previous;
  const scoreLabel = !target
    ? t("kpis.score")
    : target.metric === "nps"
      ? t("score.nps")
      : target.metric === "csat"
        ? t("score.csat")
        : target.metric === "share"
          ? t("score.share", { option: target.optionLabel ?? "" })
          : t("score.mean");
  const change =
    prev && prev.change != null
      ? { text: t(prev.significant ? "kpis.changeReal" : "kpis.changeNoise", { change: signed(prev.change) }), tone: !prev.significant ? ("neutral" as const) : prev.change > 0 ? ("good" as const) : ("bad" as const) }
      : null;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <Tile
        label={scoreLabel}
        value={target && o ? formatScore(target.metric, o.score) : "–"}
        hint={target && o ? (change?.text ?? t("score.margin", { margin: Math.round(o.margin * 10) / 10, unit: target.metric === "mean" ? "" : t("score.points"), n: o.n })) : t("kpis.noScore")}
        hintTone={change?.tone}
      />
      <Tile label={t("kpis.analysed")} value={data.analysed.toLocaleString()} hint={data.sampled ? t("kpis.ofTotal", { total: data.total.toLocaleString() }) : t("kpis.allInPeriod")} />
      <Tile label={t("kpis.questions")} value={String(data.answers.length)} hint={t("kpis.drivers", { count: data.drivers.filter((d) => d.strength !== "none").length })} />
      <Tile label={t("kpis.flagged")} value={`${data.quality.flaggedShare}%`} hint={data.quality.excludeFlagged ? t("kpis.flaggedOut") : t("kpis.flaggedIn", { n: data.quality.flagged })} />
    </div>
  );
}
