"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { useTranslations } from "next-intl";
import ScoreBadge from "../question/score-badge";

interface ScoreCardProps {
  kind: "nps" | "csat";
  value: number | null | undefined;
  n: number;
  detail?: string;
  questions: { key: string; text: string }[];
  selected: string | undefined;
  onSelect: (key: string) => void;
}

/** NPS or CSAT as a big coloured number; pick another question when there are several. */
export default function ScoreCard({ kind, value, n, detail, questions, selected, onSelect }: ScoreCardProps) {
  const t = useTranslations("results.summary");
  return (
    <ComponentCard
      title={t(kind === "nps" ? "npsTitle" : "csatTitle")}
      action={
        questions.length > 1 ? (
          <OptionSelect size="sm" className="w-48" value={selected ?? questions[0].key} onChange={onSelect} options={questions.map((q) => ({ value: q.key, label: q.text }))} ariaLabel={t("pickQuestion")} />
        ) : null
      }
    >
      <div className="flex items-center gap-4">
        <ScoreBadge kind={kind} value={value} size="lg" />
        <div className="text-sm text-gray-600 dark:text-gray-400">
          <p>{t("basedOn", { n })}</p>
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {questions.length === 1 && <p className="mt-3 truncate text-xs text-gray-500 dark:text-gray-400">{questions[0].text}</p>}
    </ComponentCard>
  );
}
