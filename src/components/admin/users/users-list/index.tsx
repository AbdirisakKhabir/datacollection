"use client";

import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import { usePathname, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { Paginated, RegionOption, RoleOption, UserRow } from "../types";
import { useUserActions } from "../use-user-actions";
import EmptyState from "./empty-state";
import FiltersBar, { type UserFilters } from "./filters-bar";
import RowActions from "./row-actions";
import UsersTable, { type SortKey } from "./users-table";

interface UsersListProps {
  initial: Paginated<UserRow>;
  initialQuery: string;
  roles: RoleOption[];
  regions: RegionOption[];
}

const FILTER_KEYS = ["search", "roleId", "status", "regionId"] as const;

export default function UsersList({ initial, initialQuery, roles, regions }: UsersListProps) {
  const t = useTranslations("users");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();

  const filters: UserFilters = {
    search: searchParams.get("search") ?? "",
    roleId: searchParams.get("roleId") ?? "",
    status: searchParams.get("status") ?? "",
    regionId: searchParams.get("regionId") ?? "",
  };
  const sort = (searchParams.get("sort") as SortKey) || "createdAt";
  const direction = (searchParams.get("direction") as "asc" | "desc") || "desc";

  // Filters, sort and page live in the URL so a filtered link works.
  const updateQuery = useCallback(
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

  const { data, isFetching, isError } = useQuery({
    queryKey: ["users", "list", queryString],
    queryFn: () => api<Paginated<UserRow>>(`/api/users${queryString ? `?${queryString}` : ""}`),
    initialData: queryString === initialQuery ? initial : undefined,
    placeholderData: keepPreviousData,
  });

  const { actions, allowed, dialogs } = useUserActions();

  const renderActions = useCallback(
    (user: UserRow) => <RowActions user={user} actions={actions} allowed={allowed(user)} />,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allowed],
  );

  const onSort = useCallback(
    (key: SortKey) => {
      const nextDirection = sort === key && direction === "asc" ? "desc" : "asc";
      updateQuery({ sort: key, direction: nextDirection });
    },
    [sort, direction, updateQuery],
  );

  const clear = () => updateQuery(Object.fromEntries(FILTER_KEYS.map((k) => [k, undefined])));
  const rows = data?.data ?? [];

  return (
    <ComponentCard bodyClassName="p-0 sm:p-0">
      <FiltersBar
        filters={filters}
        roles={roles}
        regions={regions}
        onChange={updateQuery}
        onClear={clear}
      />
      {isError ? (
        <p className="p-6 text-sm text-red-500">{t("empty")}</p>
      ) : rows.length === 0 && !isFetching ? (
        <EmptyState onClear={clear} />
      ) : (
        <UsersTable
          data={rows}
          sort={sort}
          direction={direction}
          onSort={onSort}
          renderActions={renderActions}
          loading={isFetching}
        />
      )}
      {data && (
        <DataPagination
          {...data.meta}
          onPageChange={(page) => updateQuery({ page: String(page) })}
        />
      )}
      {dialogs}
    </ComponentCard>
  );
}
