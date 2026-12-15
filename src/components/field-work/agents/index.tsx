"use client";

import { RelativeTime } from "@/components/common/date-time";
import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { formatDuration } from "@/components/responses/status-badge";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { cn } from "@/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import FieldNav from "../common/field-nav";
import FilterBar from "../common/filters";
import type { Option } from "../common/types";
import { useFieldFilters } from "../common/use-filters";

interface AgentRow {
  id: string;
  name: string;
  activeAssignments: number;
  completed: number;
  completedToday: number;
  avgSeconds: number | null;
  refusalRate: number | null;
  flaggedPct: number | null;
  rejectedPct: number | null;
  waiting: number;
  lastSyncAt: string | null;
  lastLocationAt: string | null;
}

const COLS = ["name", "activeAssignments", "completed", "completedToday", "avgSeconds", "refusalRate", "flaggedPct", "rejectedPct", "waiting", "lastSyncAt", "lastLocationAt"] as const;

/** One row per agent, sortable (spec §12.5). */
export default function AgentsPage({ surveys, regions }: { surveys: Option[]; regions: Option[] }) {
  const t = useTranslations("fieldWork.agents");
  const tw = useTranslations("fieldWork");
  const format = useFormatter();
  const { filters, update, query } = useFieldFilters();
  const [sort, setSort] = useState<{ key: (typeof COLS)[number]; dir: 1 | -1 }>({ key: "completed", dir: -1 });
  const { data = [] } = useQuery({ queryKey: ["field-agents", query], queryFn: () => api<{ data: AgentRow[] }>(`/api/field-assignments/agents${query}`).then((r) => r.data), placeholderData: keepPreviousData });
  const rows = [...data].sort((a, b) => {
    const x = a[sort.key] ?? -Infinity;
    const y = b[sort.key] ?? -Infinity;
    return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
  });
  const pct = (v: number | null) => (v == null ? "–" : `${v}%`);

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} items={[{ label: tw("title"), href: "/field-assignments" }]} />
      <FieldNav />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <FilterBar filters={filters} surveys={surveys} agents={[]} regions={regions} show={["survey", "region", "dates"]} onChange={update} />
        <div className="relative overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {COLS.map((c) => (
                  <th key={c} className="px-4 py-3 text-start font-medium whitespace-nowrap first:ps-6 last:pe-6">
                    <button type="button" className={cn("hover:text-gray-800 dark:hover:text-white/90", sort.key === c && "text-gray-800 dark:text-white/90")} onClick={() => setSort({ key: c, dir: sort.key === c ? (-sort.dir as 1 | -1) : -1 })}>
                      {t(`cols.${c}`)} {sort.key === c ? (sort.dir === 1 ? "▲" : "▼") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50 dark:hover:bg-white/2">
                  <td className="px-4 py-2.5 ps-6"><Link href={`/field-assignments?agentId=${r.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{r.name}</Link></td>
                  <td className="px-4 py-2.5">{r.activeAssignments}</td>
                  <td className="px-4 py-2.5">{format.number(r.completed)}</td>
                  <td className="px-4 py-2.5">{r.completedToday}</td>
                  <td className="px-4 py-2.5">{formatDuration(r.avgSeconds)}</td>
                  <td className="px-4 py-2.5">{pct(r.refusalRate)}</td>
                  <td className="px-4 py-2.5">{pct(r.flaggedPct)}</td>
                  <td className="px-4 py-2.5">{pct(r.rejectedPct)}</td>
                  <td className="px-4 py-2.5">{r.waiting}</td>
                  <td className="px-4 py-2.5"><RelativeTime value={r.lastSyncAt} /></td>
                  <td className="px-4 py-2.5 pe-6"><RelativeTime value={r.lastLocationAt} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="px-6 py-12 text-center text-sm text-gray-500">{t("empty")}</p>}
        </div>
      </ComponentCard>
    </>
  );
}
