"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/utils";
import type { TocHeading } from "./types";

/** "On this page": the page's headings, the one being read is highlighted. */
export default function Toc({ headings }: { headings: TocHeading[] }) {
  const t = useTranslations("docs");
  const [active, setActive] = useState<string | null>(headings[0]?.id ?? null);

  useEffect(() => {
    const els = headings.map((h) => document.getElementById(h.id)).filter(Boolean) as HTMLElement[];
    if (!els.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);

  if (!headings.length) return null;
  return (
    <nav aria-label={t("onThisPage")} className="text-sm">
      <p className="mb-3 text-xs font-semibold tracking-wide text-gray-900 uppercase dark:text-white/90">{t("onThisPage")}</p>
      <ul className="space-y-2">
        {headings.map((h) => (
          <li key={h.id} className={cn(h.level === 3 && "ps-3")}>
            <a
              href={`#${h.id}`}
              aria-current={active === h.id ? "location" : undefined}
              className={cn("block leading-snug", active === h.id ? "font-medium text-brand-600 dark:text-brand-400" : "text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white/90")}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
