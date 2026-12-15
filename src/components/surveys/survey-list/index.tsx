"use client";

import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SearchIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { SurveyListResponse, SurveyListRow, SurveyStatus } from "../common/types";
import { useSurveyActions } from "../common/use-survey-actions";
import Filters, { type SurveyFilters } from "./filters";
import RowActions from "./row-actions";
import StatusTabs from "./status-tabs";
import SurveysTable, { type SortKey } from "./surveys-table";

interface SurveyListProps {
  initial: SurveyListResponse;
  initialQuery: string;
  owners: { id: string; name: string }[];
  categories: { id: string; name: string }[];
}

const FILTER_KEYS = ["search", "channel", "categoryId", "createdById", "dateFrom", "dateTo"] as const;

/** Somaliland local day bounds (UTC+3) for the date filters. */
const dayStart = (d: string) => (d ? new Date(`${d}T00:00:00+03:00`).toISOString() : undefined);
const dayEnd = (d: string) => (d ? new Date(`${d}T23:59:59.999+03:00`).toISOString() : undefined);

export default function SurveyList({ initial, initialQuery, owners, categories }: SurveyListProps) {
  const t = useTranslations("surveys");
  const tc = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters: SurveyFilters = {
    search: searchParams.get("search") ?? "",
    channel: searchParams.get("channel") ?? "",
    categoryId: searchParams.get("categoryId") ?? "",
    createdById: searchParams.get("createdById") ?? "",
    dateFrom: searchParams.get("dateFrom") ?? "",
    dateTo: searchParams.get("dateTo") ?? "",
  };
  const tab: SurveyStatus | "ALL" = (searchParams.get("status") as SurveyStatus | null) || "ALL";
  const sort = (searchParams.get("sort") as SortKey) || "updatedAt";
  const direction = (searchParams.get("direction") as "asc" | "desc") || "desc";
  const page = Number(searchParams.get("page") ?? 1) || 1;

  const updateQuery = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  // The API wants instants; the URL keeps plain dates.
  const apiQuery = useMemo(() => {
    const p = new URLSearchParams(searchParams.toString());
    if (filters.dateFrom) p.set("dateFrom", dayStart(filters.dateFrom)!);
    if (filters.dateTo) p.set("dateTo", dayEnd(filters.dateTo)!);
    return p.toString();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const { data, isFetching } = useQuery({
    queryKey: ["surveys", "list", apiQuery],
    queryFn: () => api<SurveyListResponse>(`/api/surveys${apiQuery ? `?${apiQuery}` : ""}`),
    initialData: searchParams.toString() === initialQuery ? initial : undefined,
    placeholderData: keepPreviousData,
  });

  const { allowed, run, dialogs } = useSurveyActions();
  const renderActions = useCallback(
    (row: SurveyListRow) => <RowActions survey={row} actions={allowed(row)} onAction={(a) => run(a, row)} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowed],
  );

  const onSort = useCallback(
    (key: SortKey) => updateQuery({ sort: key, direction: sort === key && direction === "asc" ? "desc" : "asc" }),
    [sort, direction, updateQuery],
  );

  const clear = () => updateQuery(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])));
  const rows = data?.data ?? [];
  const hasFilters = FILTER_KEYS.some((k) => filters[k]);

  return (
    <ComponentCard bodyClassName="p-0 sm:p-0">
      <StatusTabs value={tab} counts={data?.counts} onChange={(s) => updateQuery({ status: s === "ALL" ? undefined : s })} />
      <Filters filters={filters} owners={owners} categories={categories} onChange={updateQuery} onClear={clear} />
      {rows.length === 0 && !isFetching ? (
        <div className="flex flex-col items-center px-6 py-16 text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400">
            <SearchIcon className="size-6" />
          </span>
          <p className="font-medium text-gray-800 dark:text-white/90">{hasFilters || tab !== "ALL" ? t("empty") : t("emptyNone")}</p>
          <p className="mt-1 mb-5 text-sm text-gray-500 dark:text-gray-400">
            {hasFilters || tab !== "ALL" ? t("emptyHint") : t("emptyNoneHint")}
          </p>
          {hasFilters && (
            <Button variant="outline" onClick={clear}>
              {tc("clearFilters")}
            </Button>
          )}
        </div>
      ) : (
        <SurveysTable data={rows} sort={sort} direction={direction} onSort={onSort} renderActions={renderActions} loading={isFetching} />
      )}
      {data && page > 0 && <DataPagination {...data.meta} onPageChange={(p) => updateQuery({ page: String(p) })} />}
      {dialogs}
    </ComponentCard>
  );
}
