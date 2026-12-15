"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RELATIVE_RANGES } from "@/lib/validation/analytics";
import { RESPONSE_CHANNELS } from "@/lib/validation/response";
import { useFormatter, useTranslations } from "next-intl";
import type { FilterValues } from "./use-results-state";
import type { ResultsMeta } from "./types";

interface FilterBarProps {
  meta: ResultsMeta;
  filters: FilterValues;
  active: boolean;
  shownCount: number | null;
  onChange: (patch: Partial<FilterValues>) => void;
  onReset: () => void;
}

/** Sticky filters shared by every tab (spec §5.1). */
export default function FilterBar({ meta, filters, active, shownCount, onChange, onReset }: FilterBarProps) {
  const t = useTranslations("results.filters");
  const tr = useTranslations("responses");
  const ts = useTranslations("share.sources");
  const format = useFormatter();
  const range = filters.relativeRange || (filters.dateFrom || filters.dateTo ? "custom" : "");

  const summary = [
    shownCount != null ? t("showing", { count: format.number(shownCount) }) : null,
    filters.regionIds ? meta.regions.find((r) => r.id === filters.regionIds)?.name : null,
    range && range !== "custom" ? t(`ranges.${range}`) : range === "custom" ? `${filters.dateFrom || "…"} – ${filters.dateTo || "…"}` : null,
    filters.customerType ? tr(`customerTypes.${filters.customerType}`) : null,
    filters.excludeFlagged ? t("excludeFlagged") : null,
  ].filter(Boolean);

  return (
    <div className="sticky top-0 z-20 -mx-4 mb-6 border-b border-gray-200 bg-gray-50/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 dark:border-gray-800 dark:bg-gray-900/95">
      <div className="flex flex-wrap gap-2 [&>*]:w-auto [&>*]:min-w-40">
        <OptionSelect
          size="sm"
          value={range}
          onChange={(v) => onChange(v === "custom" ? { relativeRange: "", dateFrom: filters.dateFrom, dateTo: filters.dateTo } : { relativeRange: v, dateFrom: "", dateTo: "" })}
          options={[...RELATIVE_RANGES.filter((r) => r !== "surveyToDate").map((r) => ({ value: r, label: t(`ranges.${r}`) })), { value: "custom", label: t("ranges.custom") }]}
          allLabel={t("ranges.surveyToDate")}
          ariaLabel={t("dates")}
        />
        <OptionSelect size="sm" value={filters.regionIds} onChange={(v) => onChange({ regionIds: v })} options={meta.regions.map((r) => ({ value: r.id, label: r.name }))} allLabel={t("allRegions")} ariaLabel={t("region")} />
        <OptionSelect size="sm" value={filters.customerType} onChange={(v) => onChange({ customerType: v })} options={["prepaid", "postpaid"].map((c) => ({ value: c, label: tr(`customerTypes.${c}`) }))} allLabel={t("allCustomers")} ariaLabel={t("customerType")} />
        <OptionSelect size="sm" value={filters.shareLinkIds} onChange={(v) => onChange({ shareLinkIds: v, sources: "" })} options={meta.links.map((l) => ({ value: l.id, label: `${l.name} (${ts(l.source)})` }))} allLabel={t("allLinks")} ariaLabel={t("link")} />
        <OptionSelect size="sm" value={filters.channels} onChange={(v) => onChange({ channels: v })} options={RESPONSE_CHANNELS.map((c) => ({ value: c, label: tr(`channels.${c}`) }))} allLabel={t("allChannels")} ariaLabel={t("channel")} />
        {meta.agents.length > 0 && (
          <OptionSelect size="sm" value={filters.agentIds} onChange={(v) => onChange({ agentIds: v })} options={meta.agents.map((a) => ({ value: a.id, label: a.name }))} allLabel={t("allAgents")} ariaLabel={t("agent")} />
        )}
        <OptionSelect size="sm" value={filters.versionIds} onChange={(v) => onChange({ versionIds: v })} options={meta.versions.map((v) => ({ value: v.id, label: t("version", { n: v.versionNo }) }))} allLabel={t("allVersions")} ariaLabel={t("versionLabel")} />
        <OptionSelect size="sm" value={filters.excludeFlagged} onChange={(v) => onChange({ excludeFlagged: v })} options={[{ value: "1", label: t("excludeFlagged") }]} allLabel={t("allCounted")} ariaLabel={t("quality")} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        {range === "custom" && (
          <div className="flex items-center gap-2">
            <Input type="date" aria-label={t("from")} value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => onChange({ dateFrom: e.target.value })} className="h-8 w-40" />
            <span className="text-gray-400">–</span>
            <Input type="date" aria-label={t("to")} value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => onChange({ dateTo: e.target.value })} className="h-8 w-40" />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
          <Switch checked={filters.includePartial === "1"} onCheckedChange={(on) => onChange({ includePartial: on ? "1" : "" })} />
          {t("includePartial")}
        </label>
        <p className="text-sm text-gray-500 dark:text-gray-400">{summary.join(" · ")}</p>
        {active && (
          <Button size="xs" variant="ghost" onClick={onReset} className="ms-auto">
            {t("reset")}
          </Button>
        )}
      </div>
    </div>
  );
}
