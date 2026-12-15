"use client";

import { Link } from "@/i18n/navigation";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

interface GroupNavProps {
  groups: readonly string[];
  active: string;
  /** Groups only a Super Admin can change. */
  locked: readonly string[];
}

/** Left menu of settings groups. */
export default function GroupNav({ groups, active, locked }: GroupNavProps) {
  const t = useTranslations("settings");
  return (
    <nav aria-label={t("title")} className="rounded-2xl border border-gray-200 bg-white p-2 dark:border-gray-800 dark:bg-white/3">
      <ul className="flex gap-1 relative overflow-x-auto no-scrollbar lg:flex-col">
        {groups.map((g) => (
          <li key={g} className="shrink-0">
            <Link
              href={`/admin/settings/${g}`}
              aria-current={g === active ? "page" : undefined}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap lg:whitespace-normal",
                g === active ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400" : "text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-white/5",
              )}
            >
              {t(`groups.${g}`)}
              {locked.includes(g) && <span className="shrink-0 text-xs font-normal text-gray-400">{t("superAdminOnly")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
