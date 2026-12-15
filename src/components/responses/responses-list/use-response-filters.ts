"use client";

import { rangeToDates, type RangeKey } from "@/components/admin/activity-log/constants";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { ResponseFilters } from "./filters";

const KEYS = ["surveyId", "status", "quality", "channel", "regionId", "shareLinkId", "agentId", "assignmentId", "range", "from", "to", "search", "includeTest"] as const;

/** Filters live in the URL so a filtered list can be shared or reloaded. */
export function useResponseFilters(fixed: Partial<ResponseFilters> = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => {
    const f = Object.fromEntries(KEYS.map((k) => [k, searchParams.get(k) ?? ""])) as unknown as ResponseFilters;
    f.range = (f.range || "") as RangeKey;
    return { ...f, ...fixed };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, fixed.surveyId]);
  const page = Number(searchParams.get("page") ?? 1) || 1;

  const update = useCallback(
    (patch: Record<string, string | undefined>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!("page" in patch)) next.delete("page");
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const clear = useCallback(() => update(Object.fromEntries(KEYS.map((k) => [k, undefined]))), [update]);

  /** What the API gets: the date filter becomes ISO bounds in UTC+3. */
  const apiFilters = useMemo(() => {
    const { dateFrom, dateTo } = rangeToDates(filters.range, filters.from, filters.to);
    const rest: Record<string, string | undefined> = { ...filters };
    delete rest.range;
    delete rest.from;
    delete rest.to;
    return { ...rest, dateFrom, dateTo };
  }, [filters]);

  return { filters, apiFilters, page, update, clear };
}
