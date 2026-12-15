"use client";

import ComponentCard from "@/components/common/component-card";
import { downloadSvgAsPng } from "@/components/charts/download-png";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { AlertTriangleIcon, BarChartIcon, CopyIcon, FileImageIcon, PlusIcon, TableIcon, VerticalDotsIcon } from "@/icons";
import { CROSSTAB_ROW_TYPES, TEXT_RESULT_TYPES, type QuestionResult } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { useFormatter, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import QuestionChart from "../question/question-chart";
import QuestionStats from "../question/question-stats";
import QuestionTable, { tableRows } from "../question/question-table";

interface QuestionCardProps {
  q: QuestionResult;
  surveyId: string;
  canExport: boolean;
  onCrosstab: (key: string) => void;
  onTexts: (key: string, other: boolean) => void;
}


/** One question's chart or table, its numbers and its menu (spec §5.2). */
export default function QuestionCard({ q, surveyId, canExport, onCrosstab, onTexts }: QuestionCardProps) {
  const t = useTranslations("results.question");
  const tt = useTranslations("results.types");
  const format = useFormatter();
  const toast = useToast();
  const chartRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [sorted, setSorted] = useState(false);
  const isText = TEXT_RESULT_TYPES.includes(q.type);
  const isFile = q.type === "FILE_UPLOAD";

  const copyTable = async () => {
    const lines = [[t("option"), t("count"), "%"].join("\t"), ...tableRows(q).map((r) => [r.label, r.count, r.pct ?? ""].join("\t"))];
    await navigator.clipboard.writeText(lines.join("\n"));
    toast.success(t("copied"));
  };

  return (
    <ComponentCard
      title={
        <span className="flex items-start gap-2">
          <span className="text-gray-400">{q.no}.</span>
          <span>{q.text}</span>
        </span>
      }
      desc={
        <span className="flex flex-wrap items-center gap-x-2">
          <span>{tt(q.type)}</span>·<span>{t("answeredSkipped", { answered: format.number(q.answered), skipped: format.number(q.skipped) })}</span>
        </span>
      }
      action={
        !isText && !isFile && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={view === "chart" ? t("showTable") : t("showChart")} onClick={() => setView(view === "chart" ? "table" : "chart")}>
              {view === "chart" ? <TableIcon className="size-4" /> : <BarChartIcon className="size-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu")} />}>
                <VerticalDotsIcon className="size-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-52">
                <DropdownMenuItem onClick={() => (view === "table" ? setView("chart") : downloadSvgAsPng(chartRef.current, `${q.key}`))}>
                  <FileImageIcon />
                  {t("downloadPng")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={copyTable}>
                  <CopyIcon />
                  {t("copyTable")}
                </DropdownMenuItem>
                {CROSSTAB_ROW_TYPES.includes(q.type) && (
                  <DropdownMenuItem onClick={() => onCrosstab(q.key)}>
                    <TableIcon />
                    {t("crosstab")}
                  </DropdownMenuItem>
                )}
                {canExport && (
                  <DropdownMenuItem render={<Link href={`/reports/new?surveyId=${surveyId}&question=${q.key}`} />}>
                    <PlusIcon />
                    {t("addToReport")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      }
    >
      <div className="space-y-4">
        {q.optionChange && (
          <p className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:bg-blue-500/10 dark:text-blue-300">
            {t("optionsChanged", { version: q.optionChange.version, options: q.optionChange.missingInOlder.join(", ") })}
          </p>
        )}
        {q.smallSample && q.answered > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangleIcon className="size-3.5" />
            {t("smallSample")}
          </p>
        )}
        {q.answered === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{t("noAnswers")}</p>
        ) : isFile ? (
          <p className="text-sm text-gray-600 dark:text-gray-400">{t("filesSent", { count: q.answered })}</p>
        ) : isText ? (
          <div className="space-y-2">
            <ul className="space-y-2">
              {(q.latestTexts ?? []).map((x) => (
                <li key={x.responseId + x.at} className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-white/3 dark:text-gray-300">
                  “{x.text}”
                </li>
              ))}
            </ul>
            <Button variant="link" className="text-sm" onClick={() => onTexts(q.key, false)}>
              {t("allTexts", { count: q.answered })}
            </Button>
          </div>
        ) : (
          <>
            <QuestionStats q={q} />
            {view === "chart" ? (
              <div ref={chartRef}>
                <QuestionChart q={q} sortByCount={sorted} />
              </div>
            ) : (
              <QuestionTable q={q} />
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {(q.type === "SINGLE_CHOICE" || q.type === "DROPDOWN") && view === "chart" && (
                <button type="button" className={cn("text-brand-500 hover:text-brand-600 dark:text-brand-400")} onClick={() => setSorted(!sorted)}>
                  {sorted ? t("optionOrder") : t("sortByCount")}
                </button>
              )}
              {(q.otherCount ?? 0) > 0 && (
                <button type="button" className="text-brand-500 hover:text-brand-600 dark:text-brand-400" onClick={() => onTexts(q.key, true)}>
                  {t("otherTexts", { count: q.otherCount! })}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </ComponentCard>
  );
}
