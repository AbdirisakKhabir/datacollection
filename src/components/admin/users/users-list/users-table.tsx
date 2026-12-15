"use client";

import { RelativeTime } from "@/components/common/date-time";
import UserAvatar from "@/components/common/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { ArrowDownIcon, ArrowUpIcon, ChevronUpDownIcon } from "@/icons";
import { cn } from "@/utils";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import StatusBadge from "../status-badge";
import type { UserRow } from "../types";
import RegionsCell from "./regions-cell";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, UserRow>();

export type SortKey = "name" | "createdAt" | "lastLoginAt";

interface UsersTableProps {
  data: UserRow[];
  sort: SortKey;
  direction: "asc" | "desc";
  onSort: (key: SortKey) => void;
  renderActions: (user: UserRow) => React.ReactNode;
  loading?: boolean;
}

function SortButton({
  label,
  active,
  direction,
  onClick,
}: {
  label: string;
  active: boolean;
  direction: "asc" | "desc";
  onClick: () => void;
}) {
  const Icon = !active ? ChevronUpDownIcon : direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-200"
    >
      {label}
      <Icon className="size-3.5" />
    </button>
  );
}

export default function UsersTable({ data, sort, direction, onSort, renderActions, loading }: UsersTableProps) {
  const t = useTranslations("users.columns");

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("name", {
          header: () => (
            <SortButton label={t("user")} active={sort === "name"} direction={direction} onClick={() => onSort("name")} />
          ),
          cell: ({ row }) => {
            const u = row.original;
            return (
              <Link href={`/admin/users/${u.id}`} className="flex items-center gap-3">
                <UserAvatar name={u.name} avatarUrl={u.avatarUrl} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">
                    {u.name}
                  </span>
                  <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{u.email}</span>
                </span>
              </Link>
            );
          },
        }),
        column.accessor("phone", {
          header: () => t("phone"),
          cell: (c) => c.getValue() ?? <span className="text-gray-400">—</span>,
        }),
        column.display({
          id: "role",
          header: () => t("role"),
          cell: ({ row }) => (
            <Badge size="sm" color={row.original.role.isLocked ? "warning" : "primary"}>
              {row.original.role.name}
            </Badge>
          ),
        }),
        column.display({
          id: "regions",
          header: () => t("regions"),
          cell: ({ row }) => <RegionsCell user={row.original} />,
        }),
        column.accessor("status", {
          header: () => t("status"),
          cell: (c) => <StatusBadge status={c.getValue()} />,
        }),
        column.accessor("lastLoginAt", {
          header: () => (
            <SortButton
              label={t("lastLogin")}
              active={sort === "lastLoginAt"}
              direction={direction}
              onClick={() => onSort("lastLoginAt")}
            />
          ),
          cell: (c) => <RelativeTime value={c.getValue()} />,
        }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">{t("actions")}</span>,
          cell: ({ row }) => <div className="flex justify-end">{renderActions(row.original)}</div>,
        }),
      ]),
    [t, sort, direction, onSort, renderActions],
  );

  const table = useTable({ features, columns, data, getRowId: (row) => row.id });

  return (
    <div className="max-w-full relative overflow-x-auto custom-scrollbar">
      <Table className={cn("text-sm", loading && "opacity-60 transition-opacity")}>
        <TableHeader className="border-b border-gray-100 dark:border-gray-800">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableCell
                  key={header.id}
                  isHeader
                  className="px-4 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 first:ps-6 last:pe-6 dark:text-gray-400"
                >
                  {header.isPlaceholder ? null : <FlexRender header={header} />}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className="hover:bg-gray-50 dark:hover:bg-white/2">
              {row.getAllCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className="px-4 py-3 whitespace-nowrap text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300"
                >
                  <FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
