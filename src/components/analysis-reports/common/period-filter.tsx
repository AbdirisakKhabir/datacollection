"use client";

import OptionSelect from "@/components/common/option-select";
import { Input } from "@/components/ui/input";
import { useTranslations } from "next-intl";

interface PeriodFilterProps {
  ranges: readonly string[];
  range: string;
  from: string;
  to: string;
  /** Label of the empty choice (e.g. "All time"); omit to always pick a range. */
  allLabel?: string;
  onChange: (patch: { range?: string; from?: string; to?: string }) => void;
}

/** A preset date range, or "custom" with from/to dates (Somaliland time). */
export default function PeriodFilter({ ranges, range, from, to, allLabel, onChange }: PeriodFilterProps) {
  const t = useTranslations("analysisReports.ranges");
  return (
    <>
      <OptionSelect size="sm" value={range} onChange={(v) => onChange({ range: v, from: "", to: "" })} options={ranges.map((r) => ({ value: r, label: t(r) }))} allLabel={allLabel} ariaLabel={t("label")} />
      {range === "custom" && (
        <>
          <Input type="date" aria-label={t("from")} value={from} max={to || undefined} onChange={(e) => onChange({ from: e.target.value })} className="h-9 w-40" />
          <Input type="date" aria-label={t("to")} value={to} min={from || undefined} onChange={(e) => onChange({ to: e.target.value })} className="h-9 w-40" />
        </>
      )}
    </>
  );
}
