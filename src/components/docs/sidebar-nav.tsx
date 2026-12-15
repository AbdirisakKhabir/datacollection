"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/utils";
import type { NavSection } from "./types";

interface SidebarNavProps {
  nav: NavSection[];
  onNavigate?: () => void;
}

/** The section menu on the left, like a docs website. */
export default function SidebarNav({ nav, onNavigate }: SidebarNavProps) {
  const t = useTranslations("docs");
  const pathname = usePathname();
  const current = pathname.replace(/^\/docs\/?/, "") || nav[0]?.pages[0]?.slug;
  return (
    <nav aria-label={t("sections")} className="space-y-6 text-sm">
      {nav.map((s) => (
        <div key={s.slug}>
          <p className="mb-2 px-3 text-xs font-semibold tracking-wide text-gray-900 uppercase dark:text-white/90">{s.title}</p>
          <ul className="space-y-0.5 border-s border-gray-200 dark:border-gray-800">
            {s.pages.map((p) => {
              const active = p.slug === current;
              return (
                <li key={p.slug}>
                  <Link
                    href={`/docs/${p.slug}`}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "-ms-px block border-s-2 py-1.5 ps-3 pe-2 leading-snug",
                      active ? "border-brand-500 font-medium text-brand-600 dark:text-brand-400" : "border-transparent text-gray-600 hover:border-gray-400 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white/90",
                    )}
                  >
                    {p.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
