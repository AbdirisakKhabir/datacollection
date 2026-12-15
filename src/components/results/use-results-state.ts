"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { toQuery } from "@/lib/api-client";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { ResultsTab } from "./types";

/** URL keys of the analytics filters (same names as the API). */
export const FILTER_KEYS = [
  "relativeRange", "dateFrom", "dateTo", "regionIds", "customerType", "shareLinkIds", "sources", "channels", "agentIds", "versionIds", "excludeFlagged", "includePartial",
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type FilterValues = Record<FilterKey, string>;

/** Tab and filters, kept in the URL so a view can be shared. */
export function useResultsState(defaultLanguage: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as FilterValues, [params]);
  const tab = ((params.get("tab") as ResultsTab) || "summary") as ResultsTab;
  // Labels in the survey's (only) language.
  const lang = defaultLanguage;

  const update = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const reset = useCallback(() => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined]))), [update]);
  /** Query string for the API: filters + lang. */
  const query = useMemo(() => toQuery({ ...filters, lang }), [filters, lang]);
  /** Filters as a JSON body (cross-tab, compare). */
  const body = useMemo(() => {
    const list = (v: string) => (v ? v.split(",") : []);
    return {
      relativeRange: filters.relativeRange || undefined,
      dateFrom: filters.dateFrom || undefined,
      dateTo: filters.dateTo || undefined,
      regionIds: list(filters.regionIds),
      customerType: filters.customerType || undefined,
      shareLinkIds: list(filters.shareLinkIds),
      sources: list(filters.sources),
      channels: list(filters.channels),
      agentIds: list(filters.agentIds),
      versionIds: list(filters.versionIds),
      excludeFlagged: filters.excludeFlagged === "1",
      includePartial: filters.includePartial === "1",
    };
  }, [filters]);
  const active = FILTER_KEYS.some((k) => filters[k]);

  return { filters, tab, lang, update, reset, query, body, active, params };
}
