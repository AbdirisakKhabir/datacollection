"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { DASHBOARD_RANGES } from "@/lib/validation/analytics";
import { RESPONSE_CHANNELS } from "@/lib/validation/response";
import { useTranslations } from "next-intl";
import PeriodFilter from "../common/period-filter";
import type { PrimaryFilters, PrimaryOptions } from "./types";

interface FiltersProps {
  value: PrimaryFilters;
  options: PrimaryOptions;
  onChange: (patch: Partial<PrimaryFilters>) => void;
  onReset: () => void;
}

/** Period, survey, category, region, channel, agent and quality. */
export default function PrimaryFiltersBar({ value, options, onChange, onReset }: FiltersProps) {
  const t = useTranslations("analysisReports.filters");
  const tr = useTranslations("responses");
  const active = Object.entries(value).some(([k, v]) => v && !(k === "range" && v === "last30"));
  return (
    <div className="flex flex-wrap items-center gap-2 [&>*]:w-auto [&>*]:min-w-40">
      <PeriodFilter ranges={DASHBOARD_RANGES} range={value.range || "last30"} from={value.from} to={value.to} onChange={onChange} />
      <OptionSelect size="sm" value={value.surveyId} onChange={(surveyId) => onChange({ surveyId })} options={options.surveys.map((s) => ({ value: s.id, label: s.name }))} allLabel={t("allSurveys")} ariaLabel={t("survey")} />
      <OptionSelect size="sm" value={value.categoryId} onChange={(categoryId) => onChange({ categoryId })} options={options.categories.map((c) => ({ value: c.id, label: c.name }))} allLabel={t("allCategories")} ariaLabel={t("category")} />
      <OptionSelect size="sm" value={value.regionId} onChange={(regionId) => onChange({ regionId })} options={options.regions.map((r) => ({ value: r.id, label: r.name }))} allLabel={t("allRegions")} ariaLabel={t("region")} />
      <OptionSelect size="sm" value={value.channel} onChange={(channel) => onChange({ channel })} options={RESPONSE_CHANNELS.map((c) => ({ value: c, label: tr(`channels.${c}`) }))} allLabel={t("allChannels")} ariaLabel={t("channel")} />
      {options.agents.length > 0 && (
        <OptionSelect size="sm" value={value.agentId} onChange={(agentId) => onChange({ agentId })} options={options.agents.map((a) => ({ value: a.id, label: a.name }))} allLabel={t("allAgents")} ariaLabel={t("agent")} />
      )}
      <OptionSelect size="sm" value={value.quality} onChange={(quality) => onChange({ quality })} options={[{ value: "excludeFlagged", label: t("excludeFlagged") }]} allLabel={t("allQuality")} ariaLabel={t("quality")} />
      {active && (
        <Button variant="ghost" size="sm" onClick={onReset}>
          {t("reset")}
        </Button>
      )}
    </div>
  );
}
