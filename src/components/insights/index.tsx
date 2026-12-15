"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import OptionSelect from "@/components/common/option-select";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import PeriodFilter from "@/components/analysis-reports/common/period-filter";
import { useUrlState } from "@/components/analysis-reports/common/use-url-state";
import type { ReportSurvey } from "@/components/analysis-reports/survey-report/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { PrinterIcon } from "@/icons";
import { api, toQuery } from "@/lib/api-client";
import Drivers from "./drivers";
import KpiStrip from "./kpi-strip";
import ScoreMix from "./score-mix";
import Section from "./section";
import MethodCard from "./method-card";
import Opportunities from "./opportunities";
import TrendCard from "./trend-card";
import { INSIGHTS_KEYS, INSIGHTS_RANGES, type Insights } from "./types";
import WordsCard from "./words-card";
import AnswersCard from "./answers-card";
import CountsCard from "./counts-card";
import TopWordsCard from "./top-words-card";

/**
 * Reports › Data analysis and insights: for one survey, what drives the
 * score, which groups differ, where to act first, how it moves over time.
 */
export default function InsightsPage({ surveys }: { surveys: ReportSurvey[] }) {
  const t = useTranslations("insights");
  const { values, update } = useUrlState(INSIGHTS_KEYS);
  const survey = surveys.find((s) => s.id === values.surveyId);
  const query = toQuery({
    ...(values.range === "custom"
      ? { dateFrom: values.from || undefined, dateTo: values.to || undefined }
      : { relativeRange: values.range || undefined }),
    target: values.target || undefined,
    option: values.option || undefined,
    excludeFlagged: values.excludeFlagged === "1" ? "true" : undefined,
  });
  const insights = useQuery({
    queryKey: ["insights", survey?.id, query],
    queryFn: () =>
      api<{ data: Insights }>(
        `/api/surveys/${survey!.id}/insights${query}`,
      ).then((r) => r.data),
    enabled: Boolean(survey),
    placeholderData: keepPreviousData,
  });
  const d = insights.data;
  const nps = d?.target?.metric === "nps";
  const min = d?.scale?.min ?? 0;
  const max = d?.scale?.max ?? 100;
  const current = d?.targets.find(
    (q) => q.key === (values.target || d.target?.key),
  );
  const typeLabel = (type: string) => t(`types.${type}` as "types.NPS");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        items={[{ label: t("crumb"), href: "/reports" }]}
        description={t("subtitle")}
        actions={
          survey && (
            <Button
              variant="outline"
              className="print:hidden"
              onClick={() => window.print()}
            >
              <PrinterIcon className="size-4" />
              {t("print")}
            </Button>
          )
        }
      />
      <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-gray-200 bg-gray-50/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-gray-800 dark:bg-gray-900/95 print:hidden">
        <div className="flex flex-wrap items-center gap-2 [&>*]:w-auto [&>*]:min-w-40">
          <OptionSelect
            size="sm"
            className="min-w-72"
            value={values.surveyId}
            onChange={(surveyId) => update({ surveyId, target: "" })}
            options={surveys.map((x) => ({
              value: x.id,
              label: `${x.code} ${x.title}`,
            }))}
            placeholder={t("chooseSurvey")}
            ariaLabel={t("survey")}
          />
          <PeriodFilter
            ranges={INSIGHTS_RANGES}
            range={values.range}
            from={values.from}
            to={values.to}
            allLabel={t("allTime")}
            onChange={update}
          />
          {d && d.targets.length > 0 && (
            <OptionSelect
              size="sm"
              className="min-w-60"
              value={values.target || d.target?.key || ""}
              onChange={(target) => update({ target, option: "" })}
              options={d.targets.map((q) => ({
                value: q.key,
                label: `${typeLabel(q.type)}: ${q.label}`,
              }))}
              ariaLabel={t("scoreQuestion")}
            />
          )}
          {current && current.options.length > 0 && (
            <OptionSelect
              size="sm"
              value={values.option || d?.target?.option || ""}
              onChange={(option) => update({ option })}
              options={current.options.map((o) => ({
                value: o.key,
                label: o.label,
              }))}
              ariaLabel={t("scoreOption")}
            />
          )}
          <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <Checkbox
              checked={values.excludeFlagged === "1"}
              onCheckedChange={(on) =>
                update({ excludeFlagged: on ? "1" : "" })
              }
            />
            {t("excludeFlagged")}
          </label>
        </div>
      </div>

      {!survey ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-700 dark:bg-white/3 dark:text-gray-400">
          {surveys.length ? t("pickSurvey") : t("noSurveys")}
        </p>
      ) : insights.isError ? (
        <p className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-red-600 dark:border-gray-800 dark:bg-white/3">
          {insights.error instanceof Error
            ? insights.error.message
            : t("error")}
        </p>
      ) : !d ? (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-8">
          <KpiStrip data={d} />

          {d.target && d.overall ? (
            <Section
              title={t("sections.score")}
              desc={
                d.target.option
                  ? t("basedOnOption", {
                      question: d.target.label,
                      option: d.target.optionLabel ?? "",
                    })
                  : t("basedOn", { question: d.target.label })
              }
            >
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <ScoreMix data={d} />
                <TrendCard
                  trend={d.trend}
                  overall={d.overall.score}
                  min={min}
                  max={max}
                />
              </div>
            </Section>
          ) : (
            <p className="rounded-2xl border border-dashed border-gray-300 bg-white p-5 text-sm text-gray-600 dark:border-gray-700 dark:bg-white/3 dark:text-gray-400">
              {d.targets.length
                ? t("noScoreAnswers", { n: d.analysed })
                : t("noScoreQuestion", { n: d.analysed })}
            </p>
          )}

          {d.target && d.overall && (
            <Section title={t("sections.why")} desc={t("sections.whyDesc")}>
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
                <div className="xl:col-span-3">
                  <Drivers
                    drivers={d.drivers}
                    overall={d.overall.score}
                    min={min}
                    max={max}
                  />
                </div>
                <div className="xl:col-span-2">
                  <Opportunities
                    items={d.opportunities}
                    nps={nps}
                    metric={d.target.metric}
                  />
                </div>
              </div>
            </Section>
          )}

          <Section title={t("sections.what")} desc={t("sections.whatDesc")}>
            <AnswersCard answers={d.answers} />
            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
              {d.text && (d.text.low.length > 0 || d.text.high.length > 0) ? (
                <WordsCard text={d.text} nps={nps} />
              ) : d.topWords.length > 0 ? (
                <TopWordsCard words={d.topWords} />
              ) : null}
              <CountsCard counts={d.counts} />
            </div>
          </Section>

          <MethodCard data={d} />
        </div>
      )}
    </>
  );
}
