"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useRouter } from "@/i18n/navigation";
import { SearchIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { cn } from "@/utils";
import { searchDocs, type Hit } from "./search";
import type { SearchEntry } from "./types";

interface SearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** ⌘K / Ctrl+K search over every documentation page. */
export default function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const t = useTranslations("docs");
  const router = useRouter();
  const [index, setIndex] = useState<SearchEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (open && !index) void api<{ data: SearchEntry[] }>("/api/docs/search-index").then((r) => setIndex(r.data)).catch(() => setIndex([]));
  }, [open, index]);

  const hits = useMemo(() => (index ? searchDocs(index, query) : []), [index, query]);
  const go = (h: Hit) => {
    onOpenChange(false);
    setQuery("");
    router.push(`/docs/${h.slug}${h.heading ? `#${h.heading.id}` : ""}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-20 translate-y-0 gap-0 p-0 sm:max-w-xl" showCloseButton={false}>
        <DialogTitle className="sr-only">{t("search")}</DialogTitle>
        <div className="flex items-center gap-3 border-b border-gray-200 px-4 dark:border-gray-800">
          <SearchIcon className="size-5 text-gray-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelected((s) => Math.min(s + 1, hits.length - 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelected((s) => Math.max(s - 1, 0));
              }
              if (e.key === "Enter" && hits[selected]) go(hits[selected]);
            }}
            placeholder={t("searchPlaceholder")}
            aria-label={t("search")}
            className="h-14 w-full border-0 bg-transparent text-base text-gray-900 outline-none focus:ring-0 dark:text-white/90"
          />
        </div>
        <div className="relative max-h-[60vh] overflow-y-auto p-2 custom-scrollbar">
          {!index ? (
            <p className="p-4 text-sm text-gray-500 dark:text-gray-400">{t("loading")}</p>
          ) : !query.trim() ? (
            <p className="p-4 text-sm text-gray-500 dark:text-gray-400">{t("searchHint")}</p>
          ) : hits.length === 0 ? (
            <p className="p-4 text-sm text-gray-500 dark:text-gray-400">{t("noResults", { query })}</p>
          ) : (
            <ul role="listbox" aria-label={t("results")}>
              {hits.map((h, i) => (
                <li key={`${h.slug}${h.heading?.id ?? ""}`} role="option" aria-selected={i === selected}>
                  <button type="button" onMouseEnter={() => setSelected(i)} onClick={() => go(h)} className={cn("w-full rounded-lg px-3 py-2.5 text-start", i === selected ? "bg-brand-50 dark:bg-brand-500/15" : "")}>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{h.section}</p>
                    <p className="text-sm font-medium text-gray-900 dark:text-white/90">
                      {h.title}
                      {h.heading && <span className="text-gray-500 dark:text-gray-400"> › {h.heading.text}</span>}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-gray-600 dark:text-gray-400">{h.snippet}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
