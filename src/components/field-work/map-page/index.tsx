"use client";

import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import FieldNav from "../common/field-nav";
import FilterBar from "../common/filters";
import type { Option } from "../common/types";
import { useFieldFilters } from "../common/use-filters";
import FieldMap from "../map";

interface MapData {
  points: { id: string; number: number; lat: number; lng: number; quality: string; agent: string | null; at: string; flags: number }[];
  areas: { id: string; name: string; agent: string; lat: number; lng: number; radiusM: number }[];
  truncated: boolean;
}

/** All field interviews on one map, clustered, with assignment areas (spec §12.4). */
export default function FieldMapPage({ surveys, agents, regions, districts = [], canViewResponses }: { surveys: Option[]; agents: Option[]; regions: Option[]; districts?: (Option & { parentId: string | null })[]; canViewResponses: boolean }) {
  const t = useTranslations("fieldWork");
  const format = useFormatter();
  const router = useRouter();
  const { filters, update, query } = useFieldFilters();
  const { data } = useQuery({ queryKey: ["field-map", query], queryFn: () => api<{ data: MapData }>(`/api/field-assignments/map${query}`).then((r) => r.data), placeholderData: keepPreviousData });

  return (
    <>
      <PageBreadcrumb pageTitle={t("mapTitle")} items={[{ label: t("title"), href: "/field-assignments" }]} />
      <FieldNav />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <FilterBar filters={filters} surveys={surveys} agents={agents} regions={regions} districts={districts} show={["survey", "agent", "region", "district", "dates", "flagged"]} onChange={update} />
        <div className="space-y-2 p-4 sm:p-6">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {t("mapCount", { count: format.number(data?.points.length ?? 0) })} {data?.truncated && t("mapTruncated")} · {t("detail.mapLegend")}
          </p>
          <FieldMap
            points={(data?.points ?? []).map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, tone: p.quality === "REJECTED" ? "rejected" : p.quality === "FLAGGED" ? "flagged" : "ok", label: `R-${String(p.number).padStart(6, "0")} · ${p.agent ?? ""} · ${format.dateTime(new Date(p.at), { dateStyle: "medium", timeStyle: "short" })}` }))}
            areas={(data?.areas ?? []).map((a) => ({ id: a.id, lat: a.lat, lng: a.lng, radiusM: a.radiusM, label: `${a.name} (${a.agent})` }))}
            onPointClick={canViewResponses ? (id) => router.push(`/responses/${id}`) : undefined}
            height="36rem"
          />
        </div>
      </ComponentCard>
    </>
  );
}
