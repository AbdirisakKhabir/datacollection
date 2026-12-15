"use client";

import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import type { Paginated } from "@/components/admin/users/types";
import Filters from "@/components/responses/responses-list/filters";
import ResponsesTable from "@/components/responses/responses-list/responses-table";
import { useResponseFilters } from "@/components/responses/responses-list/use-response-filters";
import SummaryTile from "@/components/responses/summary/summary-tile";
import type { Option, ResponseRow } from "@/components/responses/types";
import { useToast } from "@/components/ui/toast";
import { api, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { cn } from "@/utils";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import BulkBar from "./bulk-bar";
import ReviewSheet from "./review-sheet";

interface QualitySummary {
  flagged: number;
  approved: number;
  rejected: number;
  ok: number;
  byFlag: { code: string; count: number }[];
}

interface DataQualityProps {
  surveys: Option[];
  regions: Option[];
  agents?: Option[];
}

const TABS = ["FLAGGED", "APPROVED", "REJECTED"] as const;

/** Review queue for flagged responses (spec §9). */
export default function DataQuality({ surveys, regions, agents }: DataQualityProps) {
  const t = useTranslations("dataQuality");
  const tr = useTranslations("responses");
  const format = useFormatter();
  const toast = useToast();
  const can = useCan();
  const queryClient = useQueryClient();
  const { filters, apiFilters, page, update, clear } = useResponseFilters();
  const tab = (TABS as readonly string[]).includes(filters.quality) ? filters.quality : "FLAGGED";
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const flag = useSearchParams().get("flag") ?? "";
  const listQuery = toQuery({ ...apiFilters, quality: tab, flag, page: page > 1 ? page : undefined });
  const summaryQuery = toQuery({ ...apiFilters, quality: undefined });
  const { data, isFetching } = useQuery({
    queryKey: ["data-quality", listQuery],
    queryFn: () => api<Paginated<ResponseRow>>(`/api/data-quality${listQuery}`),
    placeholderData: keepPreviousData,
  });
  const { data: summary } = useQuery({
    queryKey: ["data-quality-summary", summaryQuery],
    queryFn: () => api<{ data: QualitySummary }>(`/api/data-quality/summary${summaryQuery}`).then((r) => r.data),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["data-quality"] });
    queryClient.invalidateQueries({ queryKey: ["data-quality-summary"] });
  };

  const decide = async (decision: "approve" | "reject", reason: string) => {
    setBusy(true);
    try {
      const res = await api<{ data: { changed: number } }>("/api/data-quality/review", { method: "POST", body: { ids: [...selected], decision, reason } });
      toast.success(t(decision === "approve" ? "bulk.approved" : "bulk.rejected", { count: res.data.changed }));
      setSelected(new Set());
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const rows = data?.data ?? [];
  const counts: Record<string, number> = { FLAGGED: summary?.flagged ?? 0, APPROVED: summary?.approved ?? 0, REJECTED: summary?.rejected ?? 0 };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <SummaryTile label={t("tiles.flagged")} value={format.number(counts.FLAGGED)} tone={counts.FLAGGED ? "warning" : "default"} />
        <SummaryTile label={t("tiles.approved")} value={format.number(counts.APPROVED)} />
        <SummaryTile label={t("tiles.rejected")} value={format.number(counts.REJECTED)} />
        <SummaryTile label={t("tiles.ok")} value={format.number(summary?.ok ?? 0)} />
      </div>

      {summary && summary.byFlag.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {summary.byFlag.map((f) => (
            <button
              key={f.code}
              type="button"
              onClick={() => update({ flag: flag === f.code ? undefined : f.code, quality: "FLAGGED" })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium",
                flag === f.code
                  ? "border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                  : "border-gray-200 text-gray-600 hover:border-gray-300 dark:border-gray-700 dark:text-gray-400",
              )}
            >
              {tr.has(`review.flags.${f.code}`) ? tr(`review.flags.${f.code}`) : f.code} · {f.count}
            </button>
          ))}
        </div>
      )}

      <ComponentCard bodyClassName="p-0 sm:p-0">
        <nav className="flex gap-1 border-b border-gray-100 px-4 sm:px-6 dark:border-gray-800" role="tablist">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => {
                setSelected(new Set());
                update({ quality: key === "FLAGGED" ? undefined : key });
              }}
              className={cn(
                "-mb-px border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap",
                tab === key ? "border-brand-500 text-brand-500 dark:text-brand-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
              )}
            >
              {t(`tabs.${key}`)} <span className="text-gray-400">({format.number(counts[key])})</span>
            </button>
          ))}
        </nav>
        <Filters filters={filters} surveys={surveys} regions={regions} agents={agents} showQuality={false} showStatus={false} onChange={(patch) => update(patch as Record<string, string>)} onClear={clear} />
        {can("data_quality.approve") && <BulkBar count={selected.size} busy={busy} onDecide={decide} onClear={() => setSelected(new Set())} />}
        {rows.length === 0 && !isFetching ? (
          <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t(`empty.${tab}`)}</p>
        ) : (
          <ResponsesTable
            data={rows}
            loading={isFetching}
            showSurvey
            onOpen={(r) => setOpen(r.id)}
            selected={can("data_quality.approve") ? selected : undefined}
            onSelect={can("data_quality.approve") ? setSelected : undefined}
          />
        )}
        {data && <DataPagination {...data.meta} onPageChange={(p) => update({ page: String(p) })} />}
      </ComponentCard>

      <ReviewSheet responseId={open} onClose={() => setOpen(null)} onReviewed={refresh} />
    </div>
  );
}
