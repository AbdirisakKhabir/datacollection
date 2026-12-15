"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

const TABS = [
  { key: "assignments", href: "/field-assignments" },
  { key: "map", href: "/field-assignments/map" },
  { key: "agents", href: "/field-assignments/agents" },
  { key: "devices", href: "/field-assignments/devices" },
] as const;

/** Assignments · Map · Agents · Devices (spec §12). */
export default function FieldNav() {
  const t = useTranslations("fieldWork.nav");
  const pathname = usePathname();
  const active = (href: string) => (href === "/field-assignments" ? pathname === href || /^\/field-assignments\/(?!map|agents|devices)/.test(pathname) : pathname.startsWith(href));
  return (
    <nav className="mb-6 flex gap-1 relative overflow-x-auto border-b border-gray-200 no-scrollbar dark:border-gray-800">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active(tab.href) ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap",
            active(tab.href) ? "border-brand-500 text-brand-500 dark:border-brand-400 dark:text-brand-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90",
          )}
        >
          {t(tab.key)}
        </Link>
      ))}
    </nav>
  );
}
