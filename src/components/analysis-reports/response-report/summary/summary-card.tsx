"use client";

import FormsPie from "@/components/charts/forms-pie";
import GroupedBars from "@/components/charts/grouped-bars";
import HorizontalBars from "@/components/charts/horizontal-bars";
import ValueColumns from "@/components/charts/value-columns";
import { copySvgAsPng, downloadSvgAsPng } from "@/components/charts/download-png";
import { FORMS_COLORS } from "@/components/charts/palette";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { CopyIcon } from "@/icons";
import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";
import type { SummaryQuestion } from "../types";

interface SummaryCardProps {
  q: SummaryQuestion;
}

const PIE_TYPES = new Set(["SINGLE_CHOICE", "DROPDOWN", "YES_NO"]);

/** One question like a Google Forms summary card: title, "N responses", the chart and "Copy chart". */
export default function SummaryCard({ q }: SummaryCardProps) {
  const t = useTranslations("analysisReports.responses.summary");
  const format = useFormatter();
  const toast = useToast();
  const chartRef = useRef<HTMLDivElement>(null);
  const hasChart = q.answered > 0 && Boolean(q.slices?.length || q.grid?.rows.length);

  const copy = async () => {
    if (await copySvgAsPng(chartRef.current)) toast.success(t("copied"));
    else {
      await downloadSvgAsPng(chartRef.current, `Q${q.no} ${q.key}`);
      toast.success(t("downloaded"));
    }
  };

  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 dark:border-gray-800 dark:bg-white/[0.03]">
      <header className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-base font-medium break-words text-gray-800 dark:text-white/90">{q.title}</h3>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("responses", { count: q.answered, n: format.number(q.answered) })}</p>
        </div>
        {hasChart && (
          <Button variant="ghost" size="sm" onClick={copy} className="shrink-0 text-brand-500 dark:text-brand-400">
            <CopyIcon className="size-4" />
            {t("copyChart")}
          </Button>
        )}
      </header>
      <div ref={chartRef}>
        <Body q={q} />
      </div>
    </article>
  );
}

function Body({ q }: SummaryCardProps) {
  const t = useTranslations("analysisReports.responses.summary");
  const format = useFormatter();
  if (q.answered === 0) return <p className="text-sm text-gray-500 dark:text-gray-400">{t("noResponses")}</p>;

  if (q.texts) {
    return (
      <>
        <ul className="custom-scrollbar max-h-80 space-y-2 overflow-y-auto pe-1">
          {q.texts.map((text, i) => (
            <li key={i} className="rounded-lg bg-gray-50 px-3 py-2 text-sm break-words text-gray-700 dark:bg-white/[0.04] dark:text-gray-300">
              {text}
            </li>
          ))}
        </ul>
        {q.answered > q.texts.length && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("latest", { count: q.texts.length })}</p>}
      </>
    );
  }

  if (q.grid) {
    const data = q.grid.rows.map((r) => ({ group: r.label, ...Object.fromEntries(q.grid!.columns.map((c, i) => [c.label, r.counts[i]])) }));
    return <GroupedBars data={data} series={q.grid.columns.map((c) => c.label)} />;
  }

  if (q.slices) {
    if (PIE_TYPES.has(q.type)) return <FormsPie data={q.slices.map((s) => ({ label: s.label, count: s.count, pct: s.pct }))} />;
    if (q.type === "MULTIPLE_CHOICE") {
      return (
        <>
          <HorizontalBars data={q.slices.map((s) => ({ label: s.label, count: s.count, pct: s.pct }))} color={FORMS_COLORS[0]} />
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("checkboxNote")}</p>
        </>
      );
    }
    return (
      <>
        <ValueColumns data={q.slices.map((s) => ({ label: s.label, count: s.count, pct: s.pct, color: FORMS_COLORS[0] }))} />
        {q.average != null && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{t("average", { value: format.number(q.average) })}</p>}
      </>
    );
  }

  return <p className="text-sm text-gray-500 dark:text-gray-400">{t("filesNote")}</p>;
}
