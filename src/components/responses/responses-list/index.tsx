"use client";

import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import { api, toQuery } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { Paginated } from "@/components/admin/users/types";
import type { Option, ResponseRow } from "../types";
import ExportMenu from "./export-menu";
import Filters from "./filters";
import ResponsesTable from "./responses-table";
import { useResponseFilters } from "./use-response-filters";

interface ResponsesListProps {
  /** Set on a survey's own Responses tab. */
  surveyId?: string;
  surveys?: Option[];
  regions: Option[];
  links?: Option[];
  agents?: Option[];
}

/** Filterable, paginated list of responses with the export. */
export default function ResponsesList({ surveyId, surveys, regions, links, agents }: ResponsesListProps) {
  const t = useTranslations("responses");
  const can = useCan();
  const { filters, apiFilters, page, update, clear } = useResponseFilters(surveyId ? { surveyId } : {});
  const listQuery = toQuery({ ...apiFilters, page: page > 1 ? page : undefined });

  const { data, isFetching } = useQuery({
    queryKey: ["responses", listQuery],
    queryFn: () => api<Paginated<ResponseRow>>(`/api/responses${listQuery}`),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];
  const exportable = can("responses.export") && Boolean(filters.surveyId);

  return (
    <ComponentCard
      title={t("listTitle")}
      desc={data ? t("total", { count: data.meta.total }) : undefined}
      bodyClassName="p-0 sm:p-0"
      action={exportable ? <ExportMenu filters={apiFilters} /> : surveys && can("responses.export") ? <p className="text-xs text-gray-500 dark:text-gray-400">{t("export.pickSurvey")}</p> : null}
    >
      <Filters filters={filters} surveys={surveys} regions={regions} links={links} agents={agents} onChange={(patch) => update(patch as Record<string, string>)} onClear={clear} />
      {rows.length === 0 && !isFetching ? (
        <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>
      ) : (
        <ResponsesTable data={rows} loading={isFetching} showSurvey={!surveyId} />
      )}
      {data && <DataPagination {...data.meta} onPageChange={(p) => update({ page: String(p) })} />}
    </ComponentCard>
  );
}
