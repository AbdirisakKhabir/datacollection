"use client";

import { useFormatter, useTranslations } from "next-intl";

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: { value?: number; name?: string; payload?: { count?: number; pct?: number | null; base?: number; label?: string } }[];
}

/** "214 of 845 (25.3%)" (spec §5.5). */
export default function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  const t = useTranslations("charts");
  const format = useFormatter();
  if (!active || !payload?.length) return null;
  const p = payload[0].payload ?? {};
  const count = p.count ?? payload[0].value ?? 0;
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-theme-sm dark:border-gray-800 dark:bg-gray-900">
      <p className="mb-0.5 font-medium text-gray-800 dark:text-white/90">{p.label ?? label}</p>
      <p className="text-gray-600 dark:text-gray-400">
        {p.base != null ? t("ofBase", { count: format.number(count), base: format.number(p.base) }) : format.number(count)}
        {p.pct != null && ` (${p.pct}%)`}
      </p>
    </div>
  );
}
