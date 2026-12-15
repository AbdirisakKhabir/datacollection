"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

const TABS = [
  { key: "overview", path: "" },
  { key: "builder", path: "/builder" },
  { key: "settings", path: "/settings" },
  { key: "share", path: "/share" },
  { key: "responses", path: "/responses" },
  { key: "results", path: "/results" },
  { key: "versions", path: "/versions" },
] as const;

/** Tabs between a survey's pages. */
export default function SurveyNav({ surveyId }: { surveyId: string }) {
  const t = useTranslations("surveys.nav");
  const pathname = usePathname();
  const base = `/surveys/${surveyId}`;

  return (
    <nav className="mb-6 flex gap-1 relative overflow-x-auto border-b border-gray-200 no-scrollbar dark:border-gray-800">
      {TABS.map((tab) => {
        const href = `${base}${tab.path}`;
        const active = tab.path === "" ? pathname === base : pathname.startsWith(href);
        return (
          <Link
            key={tab.key}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors",
              active
                ? "border-brand-500 text-brand-500 dark:border-brand-400 dark:text-brand-400"
                : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
            )}
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </nav>
  );
}
