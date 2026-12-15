"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { Link } from "@/i18n/navigation";
import { CopyIcon, LockIcon, PencilIcon, TableIcon, TrashBinIcon, UsersIcon, VerticalDotsIcon } from "@/icons";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import type { RoleSummary } from "../types";

interface RoleCardProps {
  role: RoleSummary;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export default function RoleCard({ role, onRename, onDuplicate, onDelete }: RoleCardProps) {
  const t = useTranslations("roles");
  const tApi = useTranslations("api");
  const can = useCan();

  const editable = can("roles.update") && !role.isLocked;
  const deletable = can("roles.delete") && !role.isSystem && !role.isLocked;
  const deleteBlocked = role.usersCount > 0;

  return (
    <div className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/admin/roles/${role.id}`}
            className="flex items-center gap-2 text-base font-semibold text-gray-800 hover:text-brand-500 dark:text-white/90"
          >
            {role.isLocked && <LockIcon className="size-4 shrink-0 text-amber-500" aria-label={t("locked")} />}
            <span className="truncate">{role.name}</span>
          </Link>
          {role.isSystem && (
            <Badge size="sm" color="gray" className="mt-1.5">
              {t("system")}
            </Badge>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-sm" aria-label={t("actions.menu", { name: role.name })} />}
          >
            <VerticalDotsIcon className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuItem render={<Link href={`/admin/roles/${role.id}`} />}>
              <TableIcon />
              {editable ? t("actions.editPermissions") : t("actions.viewPermissions")}
            </DropdownMenuItem>
            {editable && (
              <DropdownMenuItem onClick={onRename}>
                <PencilIcon />
                {t("actions.rename")}
              </DropdownMenuItem>
            )}
            {can("roles.create") && (
              <DropdownMenuItem onClick={onDuplicate}>
                <CopyIcon />
                {t("actions.duplicate")}
              </DropdownMenuItem>
            )}
            {deletable && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete} disabled={deleteBlocked}>
                  <TrashBinIcon />
                  {t("actions.delete")}
                </DropdownMenuItem>
                {deleteBlocked && (
                  <p className="px-3 pb-1 text-xs text-gray-500 dark:text-gray-400">
                    {tApi("roleHasUsers", { count: role.usersCount })}
                  </p>
                )}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="mb-5 line-clamp-2 flex-1 text-sm text-gray-500 dark:text-gray-400">
        {role.description ?? "—"}
      </p>

      <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4 text-sm dark:border-gray-800">
        <Link
          href={`/admin/users?roleId=${role.id}`}
          className="inline-flex items-center gap-1.5 text-gray-700 hover:text-brand-500 dark:text-gray-300"
        >
          <UsersIcon className="size-4" />
          {t("usersCount", { count: role.usersCount })}
        </Link>
        <span className="text-gray-500 dark:text-gray-400">
          {t("permissionsCount", { count: role.permissionsCount })}
        </span>
      </div>
    </div>
  );
}
