"use client";

import { RelativeTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { AlertTriangleIcon } from "@/icons";
import { cn } from "@/utils";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { formatDuration, QualityBadge, ResponseStatusBadge } from "../status-badge";
import type { ResponseRow } from "../types";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, ResponseRow>();

interface ResponsesTableProps {
  data: ResponseRow[];
  loading: boolean;
  showSurvey: boolean;
  /** Opens a row in a side panel instead of going to its page. */
  onOpen?: (row: ResponseRow) => void;
  selected?: Set<string>;
  onSelect?: (ids: Set<string>) => void;
}

export default function ResponsesTable({ data, loading, showSurvey, onOpen, selected, onSelect }: ResponsesTableProps) {
  const t = useTranslations("responses");

  const columns = useMemo(() => {
    const cols = [
      ...(onSelect && selected
        ? [
            column.display({
              id: "select",
              header: () => (
                <Checkbox
                  aria-label={t("selectAll")}
                  checked={data.length > 0 && data.every((r) => selected.has(r.id))}
                  onCheckedChange={(on) => onSelect(on ? new Set(data.map((r) => r.id)) : new Set())}
                />
              ),
              cell: ({ row }) => (
                <Checkbox
                  aria-label={t("selectOne", { ref: row.original.ref })}
                  checked={selected.has(row.original.id)}
                  onCheckedChange={(on) => {
                    const next = new Set(selected);
                    if (on) next.add(row.original.id);
                    else next.delete(row.original.id);
                    onSelect(next);
                  }}
                />
              ),
            }),
          ]
        : []),
      column.accessor("ref", {
        header: () => t("columns.response"),
        cell: ({ row }) => {
          const r = row.original;
          const label = (
            <span className="font-mono font-medium text-gray-800 dark:text-white/90">
              {r.ref}
              {r.isTest && (
                <Badge size="sm" color="light" className="ms-2 font-sans">
                  {t("test")}
                </Badge>
              )}
            </span>
          );
          return onOpen ? (
            <button type="button" className="text-start hover:text-brand-500" onClick={() => onOpen(r)}>
              {label}
            </button>
          ) : (
            <Link href={`/responses/${r.id}`} className="hover:text-brand-500">
              {label}
            </Link>
          );
        },
      }),
      ...(showSurvey
        ? [
            column.accessor("survey", {
              header: () => t("columns.survey"),
              cell: (c) => (
                <span className="block max-w-56 truncate" title={c.getValue().title}>
                  <span className="text-gray-500 dark:text-gray-400">{c.getValue().code}</span> {c.getValue().title}
                </span>
              ),
            }),
          ]
        : []),
      column.accessor("status", { header: () => t("columns.status"), cell: (c) => <ResponseStatusBadge status={c.getValue()} /> }),
      column.accessor("qualityStatus", {
        header: () => t("columns.quality"),
        cell: ({ row }) => (
          <span className="flex items-center gap-1.5">
            <QualityBadge status={row.original.qualityStatus} />
            {row.original.flags > 0 && (
              <span className="flex items-center gap-0.5 text-xs text-amber-600 dark:text-amber-400" title={t("flagsCount", { count: row.original.flags })}>
                <AlertTriangleIcon className="size-3.5" />
                {row.original.flags}
              </span>
            )}
          </span>
        ),
      }),
      column.accessor("channel", { header: () => t("columns.channel"), cell: (c) => t(`channels.${c.getValue()}`) }),
      column.accessor("region", { header: () => t("columns.region"), cell: (c) => c.getValue()?.name ?? "—" }),
      column.accessor("phone", { header: () => t("columns.phone"), cell: (c) => <span dir="ltr" className="font-mono text-xs">{c.getValue() ?? "—"}</span> }),
      column.accessor("shareLink", { header: () => t("columns.link"), cell: (c) => c.getValue()?.name ?? "—" }),
      column.accessor("durationSeconds", { header: () => t("columns.duration"), cell: (c) => formatDuration(c.getValue()) }),
      column.accessor("startedAt", { header: () => t("columns.started"), cell: (c) => <RelativeTime value={c.getValue()} /> }),
    ];
    return column.columns(cols);
  }, [t, showSurvey, onOpen, selected, onSelect, data]);

  const table = useTable({ features, columns, data, getRowId: (r) => r.id });

  return (
    <div className={cn("max-w-full relative overflow-x-auto custom-scrollbar transition-opacity", loading && "opacity-60")}>
      <Table className="text-sm">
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
