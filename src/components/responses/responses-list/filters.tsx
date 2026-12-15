"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Switch } from "@/components/ui/switch";
import { SearchIcon } from "@/icons";
import { QUALITY_STATUSES, RESPONSE_CHANNELS, RESPONSE_STATUSES } from "@/lib/validation/response";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { RangeKey } from "@/components/admin/activity-log/constants";
import type { Option } from "../types";

export interface ResponseFilters {
  surveyId: string;
  status: string;
  quality: string;
  channel: string;
  regionId: string;
  shareLinkId: string;
  agentId: string;
  assignmentId: string;
  range: RangeKey;
  from: string;
  to: string;
  search: string;
  includeTest: string;
}

interface FiltersProps {
  filters: ResponseFilters;
  surveys?: Option[];
  regions: Option[];
  links?: Option[];
  /** Field agents; the filter shows when there are any. */
  agents?: Option[];
  /** Quality filter hidden on the data quality page (it has its own tabs). */
  showQuality?: boolean;
  showStatus?: boolean;
  onChange: (patch: Partial<ResponseFilters>) => void;
  onClear: () => void;
}

export default function Filters({ filters, surveys, regions, links, agents, showQuality = true, showStatus = true, onChange, onClear }: FiltersProps) {
  const t = useTranslations("responses");
  const tc = useTranslations("common");
  const ta = useTranslations("activityLog.filters");
  const [search, setSearch] = useState(filters.search);
  const [prevSearch, setPrevSearch] = useState(filters.search);
  if (prevSearch !== filters.search) {
    setPrevSearch(filters.search);
    setSearch(filters.search);
  }
  useEffect(() => {
    if (search === filters.search) return;
    const id = setTimeout(() => onChange({ search }), 300);
    return () => clearTimeout(id);
  }, [search, filters.search, onChange]);

  const active = Object.entries(filters).some(([k, v]) => v && !(k === "surveyId" && !surveys));

  return (
    <div className="space-y-3 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <SearchIcon className="size-5 text-gray-500 dark:text-gray-400" />
          </InputGroupAddon>
          <InputGroupInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("filters.search")} aria-label={t("filters.search")} />
        </InputGroup>
        {surveys && (
          <OptionSelect value={filters.surveyId} onChange={(surveyId) => onChange({ surveyId, shareLinkId: "" })} options={surveys.map((s) => ({ value: s.id, label: s.name }))} allLabel={t("filters.allSurveys")} ariaLabel={t("filters.survey")} />
        )}
        {showStatus && (
          <OptionSelect value={filters.status} onChange={(status) => onChange({ status })} options={RESPONSE_STATUSES.map((s) => ({ value: s, label: t(`statuses.${s}`) }))} allLabel={t("filters.allStatuses")} ariaLabel={t("filters.status")} />
        )}
        {showQuality && (
          <OptionSelect value={filters.quality} onChange={(quality) => onChange({ quality })} options={QUALITY_STATUSES.map((s) => ({ value: s, label: t(`quality.${s}`) }))} allLabel={t("filters.allQuality")} ariaLabel={t("filters.quality")} />
        )}
        <OptionSelect value={filters.channel} onChange={(channel) => onChange({ channel })} options={RESPONSE_CHANNELS.map((c) => ({ value: c, label: t(`channels.${c}`) }))} allLabel={t("filters.allChannels")} ariaLabel={t("filters.channel")} />
        <OptionSelect value={filters.regionId} onChange={(regionId) => onChange({ regionId })} options={regions.map((r) => ({ value: r.id, label: r.name }))} allLabel={t("filters.allRegions")} ariaLabel={t("filters.region")} />
        {agents && agents.length > 0 && (
          <OptionSelect value={filters.agentId} onChange={(agentId) => onChange({ agentId, assignmentId: "" })} options={agents.map((a) => ({ value: a.id, label: a.name }))} allLabel={t("filters.allAgents")} ariaLabel={t("filters.agent")} />
        )}
        {links && links.length > 1 && (
          <OptionSelect value={filters.shareLinkId} onChange={(shareLinkId) => onChange({ shareLinkId })} options={links.map((l) => ({ value: l.id, label: l.name }))} allLabel={t("filters.allLinks")} ariaLabel={t("filters.link")} />
        )}
        <OptionSelect
          value={filters.range}
          onChange={(range) => onChange({ range: range as RangeKey, from: "", to: "" })}
          options={[
            { value: "today", label: ta("today") },
            { value: "7d", label: ta("last7") },
            { value: "30d", label: ta("last30") },
            { value: "custom", label: ta("custom") },
          ]}
          allLabel={ta("anyTime")}
          ariaLabel={ta("range")}
        />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        {filters.range === "custom" && (
          <>
            <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
              {ta("from")}
              <Input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => onChange({ from: e.target.value })} className="w-44" />
            </label>
            <label className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
              {ta("to")}
              <Input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => onChange({ to: e.target.value })} className="w-44" />
            </label>
          </>
        )}
        <label className="flex items-center gap-2 py-2 text-sm text-gray-600 dark:text-gray-400">
          <Switch checked={filters.includeTest === "1"} onCheckedChange={(on) => onChange({ includeTest: on ? "1" : "" })} />
          {t("filters.includeTest")}
        </label>
        {active && (
          <Button variant="ghost" onClick={onClear}>
            {tc("clearFilters")}
          </Button>
        )}
      </div>
    </div>
  );
}
