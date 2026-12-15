"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";

export const SECURITY_TABS = ["overview", "alerts", "sessions", "access", "emergency", "settings"] as const;
export type SecurityTab = (typeof SECURITY_TABS)[number];

const hrefOf = (tab: SecurityTab) => (tab === "overview" ? "/admin/security" : tab === "settings" ? "/admin/settings/securityPlus" : `/admin/security/${tab}`);

/** The Security Center tabs (Phase 7 §12.1). Settings opens Settings › Security+. */
export default function TabNav({ active }: { active: SecurityTab }) {
  const t = useTranslations("security.center.tabs");
  return (
    <nav aria-label={t("label")} className="mb-6 border-b border-gray-200 dark:border-gray-800">
      <ul className="relative flex gap-1 overflow-x-auto no-scrollbar">
        {SECURITY_TABS.map((tab) => (
          <li key={tab} className="shrink-0">
            <Link
              href={hrefOf(tab)}
              aria-current={tab === active ? "page" : undefined}
              className={cn(
                "-mb-px inline-block border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap",
                tab === active ? "border-brand-500 text-brand-600 dark:text-brand-400" : "border-transparent text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
              )}
            >
              {t(tab)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
