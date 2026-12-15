"use client";

import { useTranslations } from "next-intl";
import type { SummaryQuestion } from "../types";
import SummaryCard from "./summary-card";

interface QuestionSummaryProps {
  questions: SummaryQuestion[] | null;
  surveyChosen: boolean;
}

/** The Google Forms–style summary: one card per question, in survey order. */
export default function QuestionSummary({ questions, surveyChosen }: QuestionSummaryProps) {
  const t = useTranslations("analysisReports.responses.summary");
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-800 dark:text-white/90">{t("title")}</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">{surveyChosen ? t("subtitle") : t("chooseSurvey")}</p>
      </div>
      {surveyChosen && questions && (
        <div className="mx-auto max-w-4xl space-y-4">
          {questions.length ? questions.map((q) => <SummaryCard key={q.key} q={q} />) : <p className="text-sm text-gray-500 dark:text-gray-400">{t("noQuestions")}</p>}
        </div>
      )}
    </section>
  );
}
