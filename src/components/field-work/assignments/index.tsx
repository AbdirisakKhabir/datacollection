"use client";

import { RelativeTime } from "@/components/common/date-time";
import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { CheckIcon, EyeIcon, PencilIcon, PlusIcon, VerticalDotsIcon, XIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import FieldNav from "../common/field-nav";
import FilterBar from "../common/filters";
import AssignmentStatusBadge from "../common/status-badge";
import type { AssignmentRow, Option } from "../common/types";
import { useFieldFilters } from "../common/use-filters";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, AssignmentRow>();

interface Props {
  surveys: Option[];
  agents: Option[];
  regions: Option[];
}

/** Assignments with progress, waiting on phones, flags and last sync (spec §12.1). */
export default function AssignmentsList({ surveys, agents, regions }: Props) {
  const t = useTranslations("fieldWork");
  const format = useFormatter();
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const { filters, update, query } = useFieldFilters();
  const [confirm, setConfirm] = useState<{ row: AssignmentRow; kind: "cancel" | "complete" } | null>(null);
  const { data, isFetching } = useQuery({
    queryKey: ["field-assignments", query],
    queryFn: () => api<{ data: { counts: Record<string, number>; data: AssignmentRow[] } }>(`/api/field-assignments${query}`).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  const act = async () => {
    if (!confirm) return;
    try {
      await api(`/api/field-assignments/${confirm.row.id}/${confirm.kind}`, { method: "POST" });
      toast.success(t(confirm.kind === "cancel" ? "toasts.cancelled" : "toasts.completed"));
      void qc.invalidateQueries({ queryKey: ["field-assignments"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setConfirm(null);
    }
  };

  const canUpdate = can("field_assignments.update");
  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("agent", { header: () => t("cols.agent"), cell: (c) => <span className="font-medium text-gray-800 dark:text-white/90">{c.getValue().name}</span> }),
        column.accessor("survey", { header: () => t("cols.survey"), cell: (c) => <span className="block max-w-56 truncate">{c.getValue().title}</span> }),
        column.accessor("areaName", { header: () => t("cols.area") }),
        column.accessor("region", { header: () => t("cols.region"), cell: (c) => c.getValue().name }),
        column.display({ id: "dates", header: () => t("cols.dates"), cell: ({ row }) => <span className="whitespace-nowrap">{row.original.startDate} – {row.original.endDate}</span> }),
        column.display({
          id: "progress",
          header: () => t("cols.progress"),
          cell: ({ row }) => {
            const pct = Math.min(100, Math.round((row.original.completedCount / row.original.target) * 100));
            return (
              <div className="min-w-32">
                <p className="text-xs text-gray-600 dark:text-gray-400">{t("progress", { done: format.number(row.original.completedCount), target: format.number(row.original.target) })}</p>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-white/5">
                  <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          },
        }),
        column.accessor("waitingOnPhones", { header: () => t("cols.waiting") }),
        column.accessor("flagged", { header: () => t("cols.flagged"), cell: (c) => (c.getValue() ? <span className="font-medium text-amber-600">{c.getValue()}</span> : "0") }),
        column.accessor("lastSyncAt", { header: () => t("cols.lastSync"), cell: (c) => <RelativeTime value={c.getValue()} /> }),
        column.accessor("status", { header: () => t("cols.status"), cell: ({ row }) => <AssignmentStatusBadge status={row.original.status} overdue={row.original.overdue} /> }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">{t("cols.actions")}</span>,
          cell: ({ row }) => (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { name: `${row.original.agent.name} – ${row.original.areaName}` })} />}>
                  <VerticalDotsIcon className="size-5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuItem render={<Link href={`/field-assignments/${row.original.id}`} />}>
                    <EyeIcon />
                    {t("actions.view")}
                  </DropdownMenuItem>
                  {canUpdate && row.original.status !== "CANCELLED" && (
                    <>
                      <DropdownMenuItem render={<Link href={`/field-assignments/${row.original.id}/edit`} />}>
                        <PencilIcon />
                        {t("actions.edit")}
                      </DropdownMenuItem>
                      {row.original.status !== "COMPLETED" && (
                        <DropdownMenuItem onClick={() => setConfirm({ row: row.original, kind: "complete" })}>
                          <CheckIcon />
                          {t("actions.complete")}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ row: row.original, kind: "cancel" })}>
                        <XIcon />
                        {t("actions.cancel")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ),
        }),
      ]),
    [t, format, canUpdate],
  );
  const rows = data?.data ?? [];
  const table = useTable({ features, columns, data: rows, getRowId: (r) => r.id });
  const counts = data?.counts ?? {};

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        description={(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const).map((s) => `${t(`statuses.${s}`)}: ${counts[s] ?? 0}`).join(" · ")}
        actions={
          can("field_assignments.create") && (
            <Link href="/field-assignments/new" className={buttonVariants()}>
              <PlusIcon className="size-5" />
              {t("new")}
            </Link>
          )
        }
      />
      <FieldNav />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <FilterBar filters={filters} surveys={surveys} agents={agents} regions={regions} show={["survey", "agent", "region", "status", "dates"]} onChange={update} />
        <div className={isFetching ? "relative overflow-x-auto opacity-70 custom-scrollbar" : "relative overflow-x-auto custom-scrollbar"}>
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
                    <TableCell key={cell.id} className="px-4 py-3 text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300">
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!rows.length && !isFetching && <p className="px-6 py-14 text-center text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>}
        </div>
      </ComponentCard>
      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm ? t(confirm.kind === "cancel" ? "confirm.cancelTitle" : "confirm.completeTitle", { name: `${confirm.row.agent.name} – ${confirm.row.areaName}` }) : ""}
        description={t(confirm?.kind === "cancel" ? "confirm.cancelBody" : "confirm.completeBody")}
        confirmLabel={t(confirm?.kind === "cancel" ? "actions.cancel" : "actions.complete")}
        destructive={confirm?.kind === "cancel"}
        onConfirm={act}
      />
    </>
  );
}
