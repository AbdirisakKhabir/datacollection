"use client";

import { buttonVariants } from "@/components/ui/button";

import { Link } from "@/i18n/navigation";

import ExportButton from "@/components/common/export-button";
import { DownloadIcon, PieChartIcon } from "@/icons";
import { api } from "@/lib/api-client";
import type { QuestionResult, SummaryResult } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import CompareTab from "./compare-tab";
import CrosstabTab from "./crosstab-tab";
import FilterBar from "./filter-bar";
import QuestionsTab from "./questions-tab";
import SummaryTab from "./summary-tab";
import TextTab from "./text-tab";
import type { ResultsMeta, ResultsTab } from "./types";
import { useResultsState } from "./use-results-state";

const TABS: ResultsTab[] = ["summary", "questions", "crosstab", "compare", "text"];
const LIVE = ["LIVE", "PAUSED", "SCHEDULED"];

/** Survey results: filters + Summary / Questions / Cross-tab / Compare / Text answers (spec §5). */
export default function SurveyResults({ meta }: { meta: ResultsMeta }) {
  const t = useTranslations("results");
  const s = useResultsState(meta.defaultLanguage);
  const refetchInterval = LIVE.includes(meta.status) ? 60_000 : false;
  const npsKey = s.params.get("npsKey") ?? undefined;
  const csatKey = s.params.get("csatKey") ?? undefined;
  const pick = `${npsKey ? `&npsKey=${npsKey}` : ""}${csatKey ? `&csatKey=${csatKey}` : ""}`;

  const summary = useQuery({
    queryKey: ["results-summary", meta.surveyId, s.query, pick],
    queryFn: () => api<{ data: SummaryResult }>(`/api/surveys/${meta.surveyId}/results/summary${s.query}${pick}`).then((r) => r.data),
    placeholderData: keepPreviousData,
    refetchInterval,
  });
  const questions = useQuery({
    queryKey: ["results-questions", meta.surveyId, s.query],
    queryFn: () => api<{ data: QuestionResult[] }>(`/api/surveys/${meta.surveyId}/results/questions${s.query}`).then((r) => r.data),
    enabled: s.tab === "questions",
    placeholderData: keepPreviousData,
    refetchInterval,
  });

  return (
    <div>
      <FilterBar
        meta={meta}
        filters={s.filters}
        active={s.active}
        shownCount={summary.data?.completed ?? null}
        onChange={(patch) => s.update(patch as Record<string, string>)}
        onReset={s.reset}
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex gap-1 relative overflow-x-auto no-scrollbar" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={s.tab === tab}
              onClick={() => s.update({ tab: tab === "summary" ? undefined : tab })}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                s.tab === tab ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
              )}
            >
              {t(`tabs.${tab}`)}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href={`/reports/insights?surveyId=${meta.surveyId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <PieChartIcon className="size-4" />
            {t("insights")}
          </Link>
          {meta.canExport && (
            <ExportButton url={`/api/surveys/${meta.surveyId}/results/export${s.query}`} size="sm">
              <DownloadIcon className="size-4" />
              {t("exportExcel")}
            </ExportButton>
          )}
        </div>
      </div>

      {s.tab === "summary" && <SummaryTab meta={meta} data={summary.data} npsKey={npsKey} csatKey={csatKey} onPick={(p) => s.update(p)} />}
      {s.tab === "questions" && (
        <QuestionsTab
          meta={meta}
          data={questions.data}
          onCrosstab={(key) => s.update({ tab: "crosstab", rowKey: key })}
          onTexts={(key, other) => s.update({ tab: "text", textKey: key, other: other ? "1" : undefined })}
        />
      )}
      {s.tab === "crosstab" && (
        <CrosstabTab meta={meta} lang={s.lang} body={s.body} query={s.query} rowKey={s.params.get("rowKey") ?? ""} column={s.params.get("column") ?? ""} onChange={(p) => s.update(p)} />
      )}
      {s.tab === "compare" && <CompareTab meta={meta} lang={s.lang} body={s.body} />}
      {s.tab === "text" && (
        <TextTab meta={meta} lang={s.lang} query={s.query} questionKey={s.params.get("textKey") ?? ""} other={s.params.get("other") === "1"} onPick={(p) => s.update(p)} />
      )}
    </div>
  );
}
