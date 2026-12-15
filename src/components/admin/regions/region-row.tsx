"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GripVerticalIcon, PencilIcon, PlusIcon, TrashBinIcon } from "@/icons";
import { cn } from "@/utils";
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { useFormatter, useTranslations } from "next-intl";
import type { RegionRow as Row } from "./types";

interface RegionRowProps {
  row: Row;
  canUpdate: boolean;
  canCreate: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  onAddDistrict?: () => void;
  /** Drag handle props from the parent's useSortable (the row or its group moves). */
  handle?: { attributes: DraggableAttributes; listeners: DraggableSyntheticListeners };
  /** For district rows: the row itself is the sortable node. */
  rowRef?: (el: HTMLTableRowElement | null) => void;
  style?: React.CSSProperties;
  dragging?: boolean;
}

/** One region or district line: drag handle, name, code, type, status, usage, actions. */
export default function RegionRow({ row, canUpdate, canCreate, canDelete, onEdit, onToggle, onDelete, onAddDistrict, handle, rowRef, style, dragging }: RegionRowProps) {
  const t = useTranslations("regions");
  const format = useFormatter();
  const district = row.type === "DISTRICT";
  const u = row.usage;
  const used = [
    u.users && t("usage.users", { count: format.number(u.users) }),
    u.surveys && t("usage.surveys", { count: format.number(u.surveys) }),
    u.responses && t("usage.responses", { count: format.number(u.responses) }),
    u.assignments && t("usage.assignments", { count: format.number(u.assignments) }),
  ].filter(Boolean);

  return (
    <tr ref={rowRef} style={style} className={cn("bg-white dark:bg-gray-900", dragging && "relative z-10 shadow-theme-md", !row.isActive && "text-gray-400")}>
      <td className={cn("py-3 pe-3", district ? "ps-12" : "ps-6")}>
        <div className="flex items-center gap-2">
          {canUpdate && handle && (
            <span className="cursor-grab touch-none text-gray-400" aria-label={t("drag")} {...handle.attributes} {...handle.listeners}>
              <GripVerticalIcon className="size-4" />
            </span>
          )}
          <span className={cn("font-medium", row.isActive ? "text-gray-800 dark:text-white/90" : "text-gray-400 dark:text-gray-500")}>{row.name}</span>
        </div>
      </td>
      <td className="px-3 py-3 font-mono text-xs">{row.code}</td>
      <td className="px-3 py-3 text-sm">{t(district ? "kind.district" : "kind.region")}</td>
      <td className="px-3 py-3">
        <Badge size="sm" color={row.isActive ? "success" : "gray"}>
          {t(row.isActive ? "active" : "inactive")}
        </Badge>
      </td>
      <td className="px-3 py-3 text-xs text-gray-500 dark:text-gray-400">{used.length ? used.join(" · ") : t("unused")}</td>
      <td className="py-3 ps-3 pe-6">
        <div className="flex flex-wrap justify-end gap-1.5">
          {onAddDistrict && canCreate && row.isActive && (
            <Button size="xs" variant="ghost" onClick={onAddDistrict} aria-label={t("addDistrictTo", { name: row.name })}>
              <PlusIcon className="size-3.5" />
              {t("district")}
            </Button>
          )}
          {canUpdate && (
            <>
              <Button size="xs" variant="ghost" onClick={onEdit} aria-label={t("editName", { name: row.name })}>
                <PencilIcon className="size-3.5" />
              </Button>
              <Button size="xs" variant="outline" onClick={onToggle}>
                {t(row.isActive ? "deactivate" : "activate")}
              </Button>
            </>
          )}
          {canDelete && (
            <Button size="xs" variant="ghost" onClick={onDelete} aria-label={t("deleteName", { name: row.name })} className="text-red-600 hover:text-red-700">
              <TrashBinIcon className="size-3.5" />
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
