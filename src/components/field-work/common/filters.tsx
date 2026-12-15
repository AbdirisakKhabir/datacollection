"use client";

import OptionSelect from "@/components/common/option-select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useTranslations } from "next-intl";
import type { Option } from "./types";
import type { Filters } from "./use-filters";

interface FilterBarProps {
  filters: Filters;
  surveys: Option[];
  agents: Option[];
  regions: Option[];
  districts?: (Option & { parentId: string | null })[];
  show: ("survey" | "agent" | "region" | "district" | "status" | "dates" | "flagged")[];
  onChange: (patch: Partial<Filters>) => void;
}

export default function FilterBar({ filters, surveys, agents, regions, districts = [], show, onChange }: FilterBarProps) {
  const t = useTranslations("fieldWork.filters");
  const ts = useTranslations("fieldWork.statuses");
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800 [&>*]:w-auto [&>*]:min-w-44">
      {show.includes("survey") && <OptionSelect size="sm" value={filters.surveyId} onChange={(v) => onChange({ surveyId: v })} options={surveys.map((s) => ({ value: s.id, label: s.name }))} allLabel={t("allSurveys")} ariaLabel={t("survey")} />}
      {show.includes("agent") && <OptionSelect size="sm" value={filters.agentId} onChange={(v) => onChange({ agentId: v })} options={agents.map((a) => ({ value: a.id, label: a.name }))} allLabel={t("allAgents")} ariaLabel={t("agent")} />}
      {show.includes("region") && <OptionSelect size="sm" value={filters.regionId} onChange={(v) => onChange({ regionId: v, districtId: "" })} options={regions.map((r) => ({ value: r.id, label: r.name }))} allLabel={t("allRegions")} ariaLabel={t("region")} />}
      {show.includes("district") && districts.length > 0 && (
        <OptionSelect
          size="sm"
          value={filters.districtId}
          onChange={(v) => onChange({ districtId: v })}
          options={districts.filter((d) => !filters.regionId || d.parentId === filters.regionId).map((d) => ({ value: d.id, label: d.name }))}
          allLabel={t("allDistricts")}
          ariaLabel={t("district")}
        />
      )}
      {show.includes("status") && (
        <OptionSelect size="sm" value={filters.status} onChange={(v) => onChange({ status: v })} options={(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const).map((s) => ({ value: s, label: ts(s) }))} allLabel={t("allStatuses")} ariaLabel={t("status")} />
      )}
      {show.includes("dates") && (
        <>
          <Input type="date" className="h-9" aria-label={t("from")} value={filters.from} onChange={(e) => onChange({ from: e.target.value })} />
          <Input type="date" className="h-9" aria-label={t("to")} value={filters.to} onChange={(e) => onChange({ to: e.target.value })} />
        </>
      )}
      {show.includes("flagged") && (
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
          <Switch checked={filters.flaggedOnly === "1"} onCheckedChange={(on) => onChange({ flaggedOnly: on ? "1" : "" })} />
          {t("flaggedOnly")}
        </label>
      )}
    </div>
  );
}
