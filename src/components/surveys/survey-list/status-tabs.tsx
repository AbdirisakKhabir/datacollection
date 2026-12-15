"use client";

import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import type { SurveyStatus } from "../common/types";

const TABS: (SurveyStatus | "ALL")[] = ["ALL", "DRAFT", "SCHEDULED", "LIVE", "PAUSED", "CLOSED", "ARCHIVED"];

interface StatusTabsProps {
  value: SurveyStatus | "ALL";
  counts: Record<string, number> | undefined;
  onChange: (value: SurveyStatus | "ALL") => void;
}

export default function StatusTabs({ value, counts, onChange }: StatusTabsProps) {
  const t = useTranslations("surveys");
  return (
    <div role="tablist" className="flex gap-1 relative overflow-x-auto border-b border-gray-100 px-4 no-scrollbar sm:px-6 dark:border-gray-800">
      {TABS.map((tab) => {
        const active = tab === value;
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap",
              active
                ? "border-brand-500 text-brand-500 dark:border-brand-400 dark:text-brand-400"
                : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
            )}
          >
            {tab === "ALL" ? t("tabs.ALL") : t(`status.${tab}`)}
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs",
                active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" : "bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400",
              )}
            >
              {counts?.[tab] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}
