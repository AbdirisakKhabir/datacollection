"use client";

import QuestionChart from "@/components/results/question/question-chart";
import QuestionStats from "@/components/results/question/question-stats";
import QuestionTable from "@/components/results/question/question-table";
import { TEXT_RESULT_TYPES, type QuestionResult } from "@/lib/analytics-types";
import { useFormatter, useTranslations } from "next-intl";
import ChartTableCard from "../common/chart-table-card";
import DataTable from "../common/data-table";

/** One question: its chart, then the option/value table and its numbers. */
export default function QuestionSection({ q }: { q: QuestionResult }) {
  const t = useTranslations("analysisReports.survey");
  const tt = useTranslations("results.types");
  const format = useFormatter();
  if (TEXT_RESULT_TYPES.includes(q.type)) {
    return (
      <ChartTableCard
        title={`${q.no}. ${q.text}`}
        desc={`${tt(q.type)} · ${t("answered", { count: format.number(q.answered) })}${q.skipped ? ` · ${t("skipped", { count: format.number(q.skipped) })}` : ""}`}
        chart={<p className="text-sm text-gray-500 dark:text-gray-400">{t("latestTexts")}</p>}
        table={
          <DataTable
            rows={q.latestTexts ?? []}
            rowKey={(x) => x.responseId}
            empty={t("noAnswers")}
            columns={[
              { key: "text", label: t("cols.answer"), render: (x) => x.text },
              { key: "at", label: t("cols.date"), align: "end", render: (x) => format.dateTime(new Date(x.at), { dateStyle: "medium" }) },
            ]}
          />
        }
      />
    );
  }
  return (
    <ChartTableCard
      title={`${q.no}. ${q.text}`}
      desc={`${tt(q.type)} · ${t("answered", { count: format.number(q.answered) })}${q.skipped ? ` · ${t("skipped", { count: format.number(q.skipped) })}` : ""}${q.smallSample ? ` · ${t("smallSample")}` : ""}`}
      chart={q.answered ? <QuestionChart q={q} /> : <p className="text-sm text-gray-500 dark:text-gray-400">{t("noAnswers")}</p>}
      table={
        <div className="space-y-3">
          <QuestionTable q={q} />
          <QuestionStats q={q} />
        </div>
      }
    />
  );
}
