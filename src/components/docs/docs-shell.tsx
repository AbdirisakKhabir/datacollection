"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import ThemeToggleButton from "@/layout/header/theme-toggler";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, MenuIcon, SearchIcon, XIcon } from "@/icons";
import SearchDialog from "./search-dialog";
import SidebarNav from "./sidebar-nav";
import type { NavSection } from "./types";

/** The Documentation layout: top bar with search (⌘K), section menu, page. */
export default function DocsShell({ nav, children }: { nav: NavSection[]; children: React.ReactNode }) {
  const t = useTranslations("docs");
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh bg-white dark:bg-gray-950">
      <header className="sticky top-0 z-99 border-b border-gray-200 bg-white/90 backdrop-blur dark:border-gray-800 dark:bg-gray-950/90">
        <div className="mx-auto flex h-16 max-w-screen-2xl items-center gap-3 px-4 lg:px-6">
          <button type="button" className="rounded-lg p-2 text-gray-600 lg:hidden dark:text-gray-400" aria-label={t("menu")} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {menu ? <XIcon className="size-5" /> : <MenuIcon className="size-5" />}
          </button>
          <Link href="/docs" className="flex items-center gap-2.5">
            <Image src="/images/logo/telesom-logo.png" alt="Telesom" width={390} height={215} className="h-8 w-auto" unoptimized />
            <span className="text-base font-semibold text-gray-900 dark:text-white/90">{t("title")}</span>
          </Link>
          <button
            type="button"
            onClick={() => setSearch(true)}
            className="ms-auto flex h-10 w-full max-w-xs items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500 hover:border-gray-300 dark:border-gray-800 dark:bg-white/5 dark:text-gray-400"
          >
            <SearchIcon className="size-4" />
            <span className="flex-1 text-start">{t("searchPlaceholder")}</span>
            <kbd className="hidden rounded border border-gray-200 px-1.5 text-xs sm:inline dark:border-gray-700">⌘K</kbd>
          </button>
          <ThemeToggleButton />
          <Link href="/" className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 sm:flex dark:text-gray-300 dark:hover:bg-white/5">
            <ArrowLeftIcon className="size-4 rtl:rotate-180" />
            {t("backToApp")}
          </Link>
        </div>
      </header>
      <div className="mx-auto flex max-w-screen-2xl">
        <aside className={`${menu ? "block" : "hidden"} fixed inset-x-0 top-16 bottom-0 z-9 overflow-y-auto bg-white p-6 lg:sticky lg:block lg:h-[calc(100dvh-4rem)] lg:w-72 lg:shrink-0 lg:border-e lg:border-gray-200 dark:bg-gray-950 dark:lg:border-gray-800`}>
          <SidebarNav nav={nav} onNavigate={() => setMenu(false)} />
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
    </div>
  );
}
