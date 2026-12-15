"use client";

import HorizontalBars from "@/components/charts/horizontal-bars";
import { useFormatter, useTranslations } from "next-intl";
import ChartTableCard from "../common/chart-table-card";
import DataTable from "../common/data-table";
import type { BreakdownRow } from "./types";

interface BreakdownCardProps {
  title: string;
  /** Heading of the first table column. */
  column: string;
  rows: BreakdownRow[];
  label: (key: string | null) => string;
  color?: string;
  /** Colour per row key (statuses, quality). */
  colorOf?: (key: string | null) => string | undefined;
  /** Rows can overlap (e.g. flags): no Completed column and no totals. */
  overlapping?: boolean;
}

/** Responses by one field: bars, then responses · completed · share. */
export default function BreakdownCard({ title, column, rows, label, color, colorOf, overlapping }: BreakdownCardProps) {
  const t = useTranslations("analysisReports.responses");
  const format = useFormatter();
  const n = (v: number) => format.number(v);
  const total = rows.reduce((a, r) => a + r.count, 0);
  return (
    <ChartTableCard
      title={title}
      chart={rows.length ? <HorizontalBars color={color} data={rows.map((r) => ({ label: label(r.key), count: r.count, pct: r.pct, color: colorOf?.(r.key) }))} /> : <p className="text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>}
      table={
        <DataTable
          rows={rows}
          rowKey={(r) => r.key ?? "none"}
          empty={t("empty")}
          columns={[
            { key: "k", label: column, render: (r) => label(r.key) },
            { key: "n", label: t("cols.responses"), align: "end", render: (r) => n(r.count) },
            ...(overlapping ? [] : [{ key: "c", label: t("cols.completed"), align: "end" as const, render: (r: BreakdownRow) => n(r.completed) }]),
            { key: "p", label: t("cols.share"), align: "end", render: (r) => (r.pct == null ? "–" : `${r.pct}%`) },
          ]}
          footer={overlapping ? undefined : [t("total"), n(total), n(rows.reduce((a, r) => a + r.completed, 0)), total ? "100%" : ""]}
        />
      }
    />
  );
}
