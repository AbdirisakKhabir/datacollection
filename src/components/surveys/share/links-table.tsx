"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { CopyIcon, PencilIcon, QrCodeIcon, RefreshIcon, TrashBinIcon, VerticalDotsIcon, XIcon } from "@/icons";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo } from "react";
import type { ShareLinkRow } from "./types";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, ShareLinkRow>();

const STATUS_COLOR = { ACTIVE: "success", OFF: "gray", EXPIRED: "warning" } as const;

interface LinksTableProps {
  rows: ShareLinkRow[];
  canEdit: boolean;
  canDelete: boolean;
  onCopy: (row: ShareLinkRow) => void;
  onQr: (row: ShareLinkRow) => void;
  onEdit: (row: ShareLinkRow) => void;
  onToggle: (row: ShareLinkRow) => void;
  onDelete: (row: ShareLinkRow) => void;
}

/** Every link of the survey with its visits, starts and completes. */
export default function LinksTable({ rows, canEdit, canDelete, onCopy, onQr, onEdit, onToggle, onDelete }: LinksTableProps) {
  const t = useTranslations("share");
  const format = useFormatter();

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("name", {
          header: () => t("name"),
          cell: ({ row }) => (
            <div className="min-w-40">
              <p className="font-medium text-gray-800 dark:text-white/90">{row.original.name}</p>
              <p dir="ltr" className="font-mono text-xs text-gray-500 dark:text-gray-400">
                /s/{row.original.token}
              </p>
            </div>
          ),
        }),
        column.accessor("source", { header: () => t("source"), cell: (c) => t(`sources.${c.getValue()}`) }),
        column.accessor("presetRegion", { header: () => t("region"), cell: (c) => c.getValue()?.name ?? "—" }),
        column.accessor("status", {
          header: () => t("status"),
          cell: (c) => (
            <Badge size="sm" color={STATUS_COLOR[c.getValue()]}>
              {t(`statuses.${c.getValue()}`)}
            </Badge>
          ),
        }),
        column.accessor("visits", { header: () => t("visits"), cell: (c) => format.number(c.getValue()) }),
        column.accessor("starts", { header: () => t("starts"), cell: (c) => format.number(c.getValue()) }),
        column.accessor("completes", { header: () => t("completes"), cell: (c) => format.number(c.getValue()) }),
        column.accessor("completionRate", { header: () => t("rate"), cell: (c) => `${c.getValue()}%` }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">{t("actions")}</span>,
          cell: ({ row }) => {
            const r = row.original;
            return (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="icon-sm" aria-label={t("copyLink", { name: r.name })} onClick={() => onCopy(r)}>
                  <CopyIcon className="size-4" />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t("showQr", { name: r.name })} onClick={() => onQr(r)}>
                  <QrCodeIcon className="size-4" />
                </Button>
                {(canEdit || canDelete) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { name: r.name })} />}>
                      <VerticalDotsIcon className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-48">
                      {canEdit && (
                        <>
                          <DropdownMenuItem onClick={() => onEdit(r)}>
                            <PencilIcon />
                            {t("edit")}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onToggle(r)}>
                            {r.isActive ? <XIcon /> : <RefreshIcon />}
                            {r.isActive ? t("turnOff") : t("turnOn")}
                          </DropdownMenuItem>
                        </>
                      )}
                      {canDelete && r.source !== "DEFAULT" && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" disabled={r.responsesCount > 0} onClick={() => onDelete(r)}>
                            <TrashBinIcon />
                            {t("delete")}
                          </DropdownMenuItem>
                          {r.responsesCount > 0 && <p className="px-3 pb-1 text-xs text-gray-500 dark:text-gray-400">{t("hasResponsesHint")}</p>}
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            );
          },
        }),
      ]),
    [t, format, canEdit, canDelete, onCopy, onQr, onEdit, onToggle, onDelete],
  );

  const table = useTable({ features, columns, data: rows, getRowId: (r) => r.id });

  return (
    <div className="max-w-full relative overflow-x-auto custom-scrollbar">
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
      {rows.length === 0 && <p className="px-6 py-12 text-center text-sm text-gray-500">{t("empty")}</p>}
    </div>
  );
}
