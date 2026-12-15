"use client";

import type { QuestionResult } from "@/lib/analytics-types";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslations } from "next-intl";
import type { ResultsMeta } from "../types";
import QuestionCard from "./question-card";

interface QuestionsTabProps {
  meta: ResultsMeta;
  data: QuestionResult[] | undefined;
  onCrosstab: (key: string) => void;
  onTexts: (key: string, other: boolean) => void;
}

export default function QuestionsTab({ meta, data, onCrosstab, onTexts }: QuestionsTabProps) {
  const t = useTranslations("results");
  if (!data) return <div className="grid gap-6 xl:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>;
  const current = data.filter((q) => !q.removed);
  const removed = data.filter((q) => q.removed);
  const card = (q: QuestionResult) => (
    <QuestionCard key={q.key} q={q} surveyId={meta.surveyId} canExport={meta.canExport} onCrosstab={onCrosstab} onTexts={onTexts} />
  );
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">{current.map(card)}</div>
      {removed.length > 0 && (
        <section>
          <h2 className="mb-4 text-base font-semibold text-gray-800 dark:text-white/90">{t("removedQuestions")}</h2>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">{removed.map(card)}</div>
        </section>
      )}
    </div>
  );
}
