"use client";

import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { usePathname, useRouter } from "@/i18n/navigation";
import { DownloadIcon } from "@/icons";
import { ApiError, api, downloadExport, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import type { Paginated } from "../users/types";
import { rangeToDates, type RangeKey } from "./constants";
import Filters, { type LogFilters } from "./filters";
import LogDetailSheet from "./log-detail-sheet";
import LogTable from "./log-table";
import type { ActivityLogEntry } from "./types";
import type { LogUser } from "./user-filter";

interface ActivityLogProps {
  initial: Paginated<ActivityLogEntry>;
  users: LogUser[];
}

const FILTER_KEYS = ["userId", "module", "action", "range", "from", "to", "search"] as const;

export default function ActivityLog({ initial, users }: ActivityLogProps) {
  const t = useTranslations("activityLog");
  const tc = useTranslations("common");
  const toast = useToast();
  const can = useCan();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<ActivityLogEntry | null>(null);
  const [exporting, setExporting] = useState(false);

  const filters: LogFilters = {
    userId: searchParams.get("userId") ?? "",
    module: searchParams.get("module") ?? "",
    action: searchParams.get("action") ?? "",
    range: (searchParams.get("range") as RangeKey) ?? "",
    from: searchParams.get("from") ?? "",
    to: searchParams.get("to") ?? "",
    search: searchParams.get("search") ?? "",
  };
  const page = Number(searchParams.get("page") ?? 1) || 1;

  const updateQuery = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // What the API gets: the date filter becomes ISO bounds in UTC+3.
  const apiFilters = useMemo(() => {
    const { dateFrom, dateTo } = rangeToDates(filters.range, filters.from, filters.to);
    return {
      userId: filters.userId,
      module: filters.module,
      action: filters.action,
      search: filters.search,
      dateFrom,
      dateTo,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const listQuery = toQuery({ ...apiFilters, page: page > 1 ? page : undefined });
  const isDefault = listQuery === "";

  const { data, isFetching } = useQuery({
    queryKey: ["activity-logs", listQuery],
    queryFn: () => api<Paginated<ActivityLogEntry>>(`/api/activity-logs${listQuery}`),
    initialData: isDefault ? initial : undefined,
    placeholderData: keepPreviousData,
  });

  const exportCsv = async () => {
    setExporting(true);
    try {
      // Phase 7 §9.2: step-up / reason when needed, then a one-time link.
      await downloadExport(`/api/activity-logs/export${toQuery(apiFilters)}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : tc("genericError"));
    } finally {
      setExporting(false);
    }
  };

  const rows = data?.data ?? [];
  const clear = () => updateQuery(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])));

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        actions={
          can("activity_log.export") && (
            <Button variant="outline" onClick={exportCsv} disabled={exporting}>
              {exporting ? <Spinner className="size-4" /> : <DownloadIcon className="size-5" />}
              {exporting ? t("exporting") : t("export")}
            </Button>
          )
        }
      />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <Filters
          filters={filters}
          users={users}
          onChange={(patch) => updateQuery(patch as Record<string, string>)}
          onClear={clear}
        />
        {rows.length === 0 && !isFetching ? (
          <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>
        ) : (
          <LogTable data={rows} loading={isFetching} onOpen={setSelected} />
        )}
        {data && <DataPagination {...data.meta} onPageChange={(p) => updateQuery({ page: String(p) })} />}
      </ComponentCard>
      <LogDetailSheet entry={selected} onClose={() => setSelected(null)} />
    </>
  );
}
