"use client";

import ExportButton from "@/components/common/export-button";
import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import GroupedBars from "@/components/charts/grouped-bars";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Link } from "@/i18n/navigation";
import { DownloadIcon, PlusIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { CROSSTAB_COLUMN_TYPES, CROSSTAB_ROW_TYPES, type CrosstabResult } from "@/lib/analytics-types";
import { CROSSTAB_FIELDS } from "@/lib/validation/analytics";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { parseColumn } from "@/lib/crosstab-column";
import type { ResultsMeta } from "../types";
import CrosstabTable, { cellValue, type ValueMode } from "./crosstab-table";

interface CrosstabTabProps {
  meta: ResultsMeta;
  lang: string;
  body: Record<string, unknown>;
  query: string;
  rowKey: string;
  column: string;
  onChange: (patch: { rowKey?: string; column?: string }) => void;
}

const ROW_TYPES = CROSSTAB_ROW_TYPES;
const COL_TYPES = CROSSTAB_COLUMN_TYPES;

export default function CrosstabTab({ meta, lang, body, query, rowKey, column, onChange }: CrosstabTabProps) {
  const t = useTranslations("results.crosstab");
  const tf = useTranslations("analytics.fields");
  const [mode, setMode] = useState<ValueMode>("column");
  const [view, setView] = useState<"table" | "grouped" | "stacked">("table");
  const label = (q: ResultsMeta["questions"][number]) => q.texts[lang] || q.texts[meta.defaultLanguage] || q.key;
  const rowQs = meta.questions.filter((q) => ROW_TYPES.includes(q.type) && !q.removed);
  const row = rowKey || rowQs[0]?.key || "";
  const col = column || "field:region";
  const colQs = meta.questions.filter((q) => COL_TYPES.includes(q.type) && !q.removed && q.key !== row);

  const { data, isFetching, error } = useQuery({
    queryKey: ["crosstab", meta.surveyId, row, col, JSON.stringify(body), lang],
    queryFn: () =>
      api<{ data: CrosstabResult }>(`/api/surveys/${meta.surveyId}/results/crosstab`, {
        method: "POST",
        body: { rowKey: row, column: parseColumn(col), filters: body, language: lang },
      }).then((r) => r.data),
    enabled: Boolean(row),
    placeholderData: keepPreviousData,
  });

  const chartData = data
    ? data.columns.map((c, ci) => ({
        group: c.label,
        ...Object.fromEntries(data.rows.map((r, ri) => [r.label, view === "stacked" ? (cellValue(data, ri, ci, "column") ?? 0) : (cellValue(data, ri, ci, mode) ?? 0)])),
      }))
    : [];

  return (
    <div className="space-y-6">
      <ComponentCard>
        <div className="flex flex-wrap items-end gap-3 [&>label]:min-w-64 [&>label]:flex-1">
          <label className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
            {t("rows")}
            <OptionSelect size="sm" value={row} onChange={(v) => onChange({ rowKey: v })} options={rowQs.map((q) => ({ value: q.key, label: label(q) }))} ariaLabel={t("rows")} />
          </label>
          <label className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
            {t("columns")}
            <OptionSelect
              size="sm"
              value={col}
              onChange={(v) => onChange({ column: v })}
              options={[...CROSSTAB_FIELDS.map((f) => ({ value: `field:${f}`, label: tf(f) })), ...colQs.map((q) => ({ value: `q:${q.key}`, label: label(q) }))]}
              ariaLabel={t("columns")}
            />
          </label>
          <div className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
            {t("values")}
            <ToggleGroup variant="outline" size="sm" value={[mode]} onValueChange={(v) => v[0] && setMode(v[0] as ValueMode)}>
              <ToggleGroupItem value="count">{t("count")}</ToggleGroupItem>
              <ToggleGroupItem value="row">{t("rowPct")}</ToggleGroupItem>
              <ToggleGroupItem value="column">{t("columnPct")}</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <div className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
            {t("view")}
            <ToggleGroup variant="outline" size="sm" value={[view]} onValueChange={(v) => v[0] && setView(v[0] as typeof view)}>
              <ToggleGroupItem value="table">{t("table")}</ToggleGroupItem>
              <ToggleGroupItem value="grouped">{t("grouped")}</ToggleGroupItem>
              <ToggleGroupItem value="stacked">{t("stacked")}</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      </ComponentCard>

      {error ? (
        <p className="text-sm text-red-600">{error instanceof Error ? error.message : String(error)}</p>
      ) : !data ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <ComponentCard
          title={`${data.rowText} × ${data.columnLabel}`}
          className={isFetching ? "opacity-70" : undefined}
          action={
            meta.canExport && (
              <div className="flex gap-2">
                <ExportButton url={`/api/surveys/${meta.surveyId}/results/crosstab/export${query}${query ? "&" : "?"}rowKey=${encodeURIComponent(row)}&column=${encodeURIComponent(col)}`} size="sm">
                  <DownloadIcon className="size-4" />
                  {t("excel")}
                </ExportButton>
                <Link href={`/reports/new?surveyId=${meta.surveyId}&crosstab=${encodeURIComponent(`${row}|${col}`)}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  <PlusIcon className="size-4" />
                  {t("addToReport")}
                </Link>
              </div>
            )
          }
        >
          {view === "table" ? (
            <CrosstabTable x={data} mode={mode} />
          ) : (
            <GroupedBars data={chartData} series={data.rows.map((r) => r.label)} stacked={view === "stacked"} percent={view === "stacked" || mode !== "count"} />
          )}
        </ComponentCard>
      )}
    </div>
  );
}
