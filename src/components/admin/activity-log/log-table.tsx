"use client";

import { DateTime } from "@/components/common/date-time";
import UserAvatar from "@/components/common/user-avatar";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/utils";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import ActionLabel from "./action-label";
import ModuleBadge from "./module-badge";
import type { ActivityLogEntry } from "./types";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, ActivityLogEntry>();

interface LogTableProps {
  data: ActivityLogEntry[];
  loading: boolean;
  onOpen: (entry: ActivityLogEntry) => void;
}

export default function LogTable({ data, loading, onOpen }: LogTableProps) {
  const t = useTranslations("activityLog.columns");

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("createdAt", {
          header: () => t("date"),
          cell: (c) => <DateTime value={c.getValue()} />,
        }),
        column.accessor("userName", {
          header: () => t("user"),
          cell: ({ row }) => (
            <span className="flex items-center gap-2">
              <UserAvatar name={row.original.userName} avatarUrl={row.original.user?.avatarUrl} size="xs" />
              <span className="font-medium text-gray-800 dark:text-white/90">{row.original.userName}</span>
            </span>
          ),
        }),
        column.accessor("module", {
          header: () => t("module"),
          cell: (c) => <ModuleBadge module={c.getValue()} />,
        }),
        column.accessor("action", {
          header: () => t("action"),
          cell: (c) => <ActionLabel action={c.getValue()} />,
        }),
        column.accessor("description", {
          header: () => t("description"),
          cell: (c) => <span className="block max-w-md truncate whitespace-normal sm:whitespace-nowrap">{c.getValue()}</span>,
        }),
        column.accessor("ipAddress", {
          header: () => t("ip"),
          cell: (c) => <span className="font-mono text-xs">{c.getValue() ?? "—"}</span>,
        }),
      ]),
    [t],
  );

  const table = useTable({ features, columns, data, getRowId: (r) => r.id });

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
                  <FlexRender header={header} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              tabIndex={0}
              onClick={() => onOpen(row.original)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpen(row.original);
                }
              }}
              className="cursor-pointer outline-none hover:bg-gray-50 focus-visible:bg-brand-50 dark:hover:bg-white/2 dark:focus-visible:bg-brand-500/10"
            >
              {row.getAllCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className="px-4 py-3 whitespace-nowrap text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300"
                >
                  <FlexRender cell={cell} />
                </TableCell>
              ))}
            </tr>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
