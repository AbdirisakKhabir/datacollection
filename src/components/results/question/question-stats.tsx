"use client";

import type { QuestionResult } from "@/lib/analytics-types";
import { useFormatter, useTranslations } from "next-intl";
import ScoreBadge from "./score-badge";

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
      <p className="text-base font-semibold text-gray-800 tabular-nums dark:text-white/90">{children}</p>
    </div>
  );
}

/** The numbers next to a chart: average, CSAT, NPS groups, min/max. */
export default function QuestionStats({ q }: { q: QuestionResult }) {
  const t = useTranslations("results.question");
  const format = useFormatter();
  const dash = (v: number | null | undefined, suffix = "") => (v == null ? "–" : `${format.number(v)}${suffix}`);

  if (q.type === "RATING")
    return (
      <div className="flex flex-wrap gap-6">
        <Stat label={t("average")}>{dash(q.average, " / 5")}</Stat>
        <Stat label={t("csat")}>
          <ScoreBadge kind="csat" value={q.csat} />
        </Stat>
      </div>
    );
  if (q.type === "NPS")
    return (
      <div className="flex flex-wrap gap-6">
        <Stat label={t("nps")}>
          <ScoreBadge kind="nps" value={q.nps?.score} />
        </Stat>
        <Stat label={t("promoters")}>{dash(q.nps?.promotersPct, "%")}</Stat>
        <Stat label={t("passives")}>{dash(q.nps?.passivesPct, "%")}</Stat>
        <Stat label={t("detractors")}>{dash(q.nps?.detractorsPct, "%")}</Stat>
      </div>
    );
  if (q.type === "LINEAR_SCALE")
    return (
      <div className="flex flex-wrap gap-6">
        <Stat label={t("average")}>{dash(q.average, q.distribution?.length ? ` / ${q.distribution[q.distribution.length - 1].value}` : "")}</Stat>
        <Stat label={t("median")}>{dash(q.median)}</Stat>
        {q.lowLabel && <Stat label={t("scaleEnds")}>{`${q.distribution?.[0]?.value ?? ""} = ${q.lowLabel}${q.highLabel ? ` · ${q.distribution?.at(-1)?.value} = ${q.highLabel}` : ""}`}</Stat>}
      </div>
    );
  if (q.type === "NUMBER")
    return (
      <div className="flex flex-wrap gap-6">
        <Stat label={t("average")}>{dash(q.average)}</Stat>
        <Stat label={t("median")}>{dash(q.median)}</Stat>
        <Stat label={t("min")}>{dash(q.min)}</Stat>
        <Stat label={t("max")}>{dash(q.max)}</Stat>
      </div>
    );
  return null;
}
