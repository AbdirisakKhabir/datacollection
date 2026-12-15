"use client";

import OptionSelect from "@/components/common/option-select";
import { Input } from "@/components/ui/input";
import { DASHBOARD_RANGES } from "@/lib/validation/analytics";
import { useTranslations } from "next-intl";

export interface DashFilters {
  range: string;
  from: string;
  to: string;
  categoryId: string;
  regionId: string;
}

interface FiltersProps {
  value: DashFilters;
  categories: { id: string; name: string }[];
  regions: { id: string; name: string }[];
  onChange: (patch: Partial<DashFilters>) => void;
}

/** Date range, category and region (spec §4.1). */
export default function DashboardFilters({ value, categories, regions, onChange }: FiltersProps) {
  const t = useTranslations("dashboard.analytics");
  return (
    <div className="flex flex-wrap items-center gap-2 [&>*]:w-auto [&>*]:min-w-44">
      <OptionSelect size="sm" value={value.range || "last30"} onChange={(range) => onChange({ range })} options={DASHBOARD_RANGES.map((r) => ({ value: r, label: t(`ranges.${r}`) }))} ariaLabel={t("dates")} />
      {value.range === "custom" && (
        <>
          <Input type="date" className="h-9" aria-label={t("from")} value={value.from} onChange={(e) => onChange({ from: e.target.value })} />
          <Input type="date" className="h-9" aria-label={t("to")} value={value.to} onChange={(e) => onChange({ to: e.target.value })} />
        </>
      )}
      <OptionSelect size="sm" value={value.categoryId} onChange={(categoryId) => onChange({ categoryId })} options={categories.map((c) => ({ value: c.id, label: c.name }))} allLabel={t("allCategories")} ariaLabel={t("category")} />
      <OptionSelect size="sm" value={value.regionId} onChange={(regionId) => onChange({ regionId })} options={regions.map((r) => ({ value: r.id, label: r.name }))} allLabel={t("allRegions")} ariaLabel={t("region")} />
    </div>
  );
}
