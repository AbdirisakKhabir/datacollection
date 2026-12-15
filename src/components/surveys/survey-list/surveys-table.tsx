"use client";

import { DateTime, RelativeTime } from "@/components/common/date-time";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { ArrowDownIcon, ArrowUpIcon, ChevronUpDownIcon } from "@/icons";
import { cn } from "@/utils";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import ChannelIcons from "../common/channel-icons";
import SurveyStatusBadge from "../common/status-badge";
import type { SurveyListRow } from "../common/types";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, SurveyListRow>();
const DATE = { dateStyle: "medium" } as const;

export type SortKey = "updatedAt" | "title" | "startAt";

interface SurveysTableProps {
  data: SurveyListRow[];
  sort: SortKey;
  direction: "asc" | "desc";
  onSort: (key: SortKey) => void;
  renderActions: (row: SurveyListRow) => React.ReactNode;
  loading: boolean;
}

function SortHeader({ label, active, direction, onClick }: { label: string; active: boolean; direction: string; onClick: () => void }) {
  const Icon = !active ? ChevronUpDownIcon : direction === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-gray-700 dark:hover:text-gray-200">
      {label}
      <Icon className="size-3.5" />
    </button>
  );
}

export default function SurveysTable({ data, sort, direction, onSort, renderActions, loading }: SurveysTableProps) {
  const t = useTranslations("surveys");

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("code", {
          header: () => t("columns.code"),
          cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span>,
        }),
        column.accessor("title", {
          header: () => <SortHeader label={t("columns.title")} active={sort === "title"} direction={direction} onClick={() => onSort("title")} />,
          cell: ({ row }) => (
            <Link href={`/surveys/${row.original.id}`} className="block max-w-72">
              <span className="block truncate font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{row.original.title}</span>
              {row.original.category && (
                <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{row.original.category.name}</span>
              )}
            </Link>
          ),
        }),
        column.accessor("status", {
          header: () => t("columns.status"),
          cell: (c) => <SurveyStatusBadge status={c.getValue()} />,
        }),
        column.accessor("channels", {
          header: () => t("columns.channels"),
          cell: (c) => <ChannelIcons channels={c.getValue()} />,
        }),
        column.display({
          id: "schedule",
          header: () => <SortHeader label={t("columns.schedule")} active={sort === "startAt"} direction={direction} onClick={() => onSort("startAt")} />,
          cell: ({ row }) => {
            const { startAt, endAt } = row.original;
            return (
              <span className="text-xs">
                {startAt ? <DateTime value={startAt} options={DATE} /> : t("startOnPublish")}
                {" → "}
                {endAt ? <DateTime value={endAt} options={DATE} /> : t("noEnd")}
              </span>
            );
          },
        }),
        column.display({
          id: "version",
          header: () => t("columns.version"),
          cell: ({ row }) =>
            row.original.versionNo ? (
              <span className="text-xs">
                {t("versionShort", { n: row.original.versionNo })}
                {row.original.hasDraft && row.original.wasEverPublished && (
                  <span className="ms-1 rounded bg-amber-50 px-1 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">+</span>
                )}
              </span>
            ) : null,
        }),
        column.display({
          id: "owner",
          header: () => t("columns.owner"),
          cell: ({ row }) => <span className="text-xs">{row.original.owner.name}</span>,
        }),
        column.accessor("updatedAt", {
          header: () => <SortHeader label={t("columns.updated")} active={sort === "updatedAt"} direction={direction} onClick={() => onSort("updatedAt")} />,
          cell: (c) => <RelativeTime value={c.getValue()} />,
        }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">{t("columns.actions")}</span>,
          cell: ({ row }) => <div className="flex justify-end">{renderActions(row.original)}</div>,
        }),
      ]),
    [t, sort, direction, onSort, renderActions],
  );

  const table = useTable({ features, columns, data, getRowId: (r) => r.id });

  return (
    <div className="max-w-full relative overflow-x-auto custom-scrollbar">
      <Table className={cn("text-sm", loading && "opacity-60 transition-opacity")}>
        <TableHeader className="border-b border-gray-100 dark:border-gray-800">
          {table.getHeaderGroups().map((g) => (
            <TableRow key={g.id}>
              {g.headers.map((h) => (
                <TableCell key={h.id} isHeader className="px-4 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 first:ps-6 last:pe-6 dark:text-gray-400">
                  <FlexRender header={h} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id} className="hover:bg-gray-50 dark:hover:bg-white/2">
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className="px-4 py-3 whitespace-nowrap text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300">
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
