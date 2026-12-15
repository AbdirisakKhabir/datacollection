"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { PencilIcon, PlusIcon, RefreshIcon, TrashBinIcon, VerticalDotsIcon, XIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { createColumnHelper, FlexRender, tableFeatures, useTable } from "@tanstack/react-table";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import CategoryDialog from "./category-dialog";
import type { CategoryRow } from "./types";

const features = tableFeatures({});
const column = createColumnHelper<typeof features, CategoryRow>();

/** Survey categories: list, create, rename, (de)activate and delete. */
export default function SurveyCategories({ initial }: { initial: CategoryRow[] }) {
  const t = useTranslations("surveys.categoriesPage");
  const ts = useTranslations("surveys");
  const toast = useToast();
  const can = useCan();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState(initial);
  const [dialog, setDialog] = useState<CategoryRow | "new" | null>(null);
  const [toDelete, setToDelete] = useState<CategoryRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const replace = (row: CategoryRow) => setRows((list) => (list.some((r) => r.id === row.id) ? list.map((r) => (r.id === row.id ? row : r)) : [...list, row]));

  const toggleActive = async (row: CategoryRow) => {
    try {
      const res = await api<{ data: CategoryRow }>(`/api/survey-categories/${row.id}`, {
        method: "PATCH",
        body: { name: row.name, description: row.description, isActive: !row.isActive },
      });
      replace(res.data);
      toast.success(t(res.data.isActive ? "toasts.activated" : "toasts.deactivated", { name: row.name }));
      queryClient.invalidateQueries({ queryKey: ["surveys"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/survey-categories/${toDelete.id}`, { method: "DELETE" });
      setRows((list) => list.filter((r) => r.id !== toDelete.id));
      toast.success(t("toasts.deleted", { name: toDelete.name }));
      setToDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  };

  const canEdit = can("surveys.update");
  const canDelete = can("surveys.delete");

  const columns = useMemo(
    () =>
      column.columns([
        column.accessor("name", {
          header: () => t("name"),
          cell: (c) => <span className="font-medium text-gray-800 dark:text-white/90">{c.getValue()}</span>,
        }),
        column.accessor("description", {
          header: () => t("description"),
          cell: (c) => <span className="block max-w-md truncate whitespace-normal text-gray-600 dark:text-gray-400">{c.getValue() ?? "—"}</span>,
        }),
        column.accessor("surveysCount", {
          header: () => t("surveys"),
          cell: ({ row }) =>
            row.original.surveysCount > 0 ? (
              <Link href={`/surveys?categoryId=${row.original.id}`} className="text-brand-500 hover:text-brand-600 dark:text-brand-400">
                {ts("count", { count: row.original.surveysCount })}
              </Link>
            ) : (
              <span className="text-gray-400">{ts("count", { count: 0 })}</span>
            ),
        }),
        column.accessor("isActive", {
          header: () => t("status"),
          cell: (c) => (
            <Badge size="sm" color={c.getValue() ? "success" : "gray"}>
              {c.getValue() ? t("active") : t("inactive")}
            </Badge>
          ),
        }),
        column.display({
          id: "actions",
          header: () => <span className="sr-only">{t("actions")}</span>,
          cell: ({ row }) =>
            canEdit || canDelete ? (
              <div className="flex justify-end">
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { name: row.original.name })} />}>
                    <VerticalDotsIcon className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-48">
                    {canEdit && (
                      <>
                        <DropdownMenuItem onClick={() => setDialog(row.original)}>
                          <PencilIcon />
                          {t("edit")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toggleActive(row.original)}>
                          {row.original.isActive ? <XIcon /> : <RefreshIcon />}
                          {row.original.isActive ? t("deactivate") : t("activate")}
                        </DropdownMenuItem>
                      </>
                    )}
                    {canDelete && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" disabled={row.original.surveysCount > 0} onClick={() => setToDelete(row.original)}>
                          <TrashBinIcon />
                          {t("delete")}
                        </DropdownMenuItem>
                        {row.original.surveysCount > 0 && <p className="px-3 pb-1 text-xs text-gray-500 dark:text-gray-400">{t("inUseHint")}</p>}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : null,
        }),
      ]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, ts, canEdit, canDelete],
  );

  const table = useTable({ features, columns, data: rows, getRowId: (r) => r.id });

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        items={[{ label: ts("title"), href: "/surveys" }]}
        description={t("subtitle")}
        actions={
          canEdit && (
            <Button onClick={() => setDialog("new")}>
              <PlusIcon className="size-5" />
              {t("new")}
            </Button>
          )
        }
      />
      <ComponentCard bodyClassName="p-0 sm:p-0">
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
                    <TableCell key={cell.id} className="px-4 py-3 text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300">
                      <FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length === 0 && <p className="px-6 py-12 text-center text-sm text-gray-500">{t("empty")}</p>}
        </div>
      </ComponentCard>

      <CategoryDialog
        target={dialog}
        onClose={() => setDialog(null)}
        onSaved={(row, created) => {
          replace(row);
          setDialog(null);
          toast.success(t(created ? "toasts.created" : "toasts.saved", { name: row.name }));
          queryClient.invalidateQueries({ queryKey: ["surveys"] });
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("deleteTitle", { name: toDelete?.name ?? "" })}
        description={t("deleteBody")}
        confirmLabel={t("delete")}
        destructive
        pending={deleting}
        onConfirm={remove}
      />
    </>
  );
}
