"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { toQuery } from "@/lib/api-client";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

export const FILTER_KEYS = ["surveyId", "agentId", "regionId", "districtId", "status", "from", "to", "flaggedOnly"] as const;
export type Filters = Record<(typeof FILTER_KEYS)[number], string>;

/** Filters kept in the URL. */
export function useFieldFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = useMemo(() => Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Filters, [params]);
  const update = useCallback(
    (patch: Partial<Filters>) => {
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
  return { filters, update, query: toQuery(filters) };
}
