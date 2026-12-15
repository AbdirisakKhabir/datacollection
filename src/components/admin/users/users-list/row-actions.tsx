"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { Link } from "@/i18n/navigation";
import { EyeIcon, KeyIcon, LockIcon, PencilIcon, TrashBinIcon, UserIcon, VerticalDotsIcon } from "@/icons";
import { useTranslations } from "next-intl";
import type { UserRow } from "../types";
import type { useUserActions } from "../use-user-actions";

type Actions = ReturnType<typeof useUserActions>;

interface RowActionsProps {
  user: UserRow;
  actions: Actions["actions"];
  allowed: ReturnType<Actions["allowed"]>;
}

export default function RowActions({ user, actions, allowed }: RowActionsProps) {
  const t = useTranslations("users.actions");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { name: user.name })} />}
      >
        <VerticalDotsIcon className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem render={<Link href={`/admin/users/${user.id}`} />}>
          <EyeIcon />
          {t("view")}
        </DropdownMenuItem>
        {allowed.edit && (
          <DropdownMenuItem render={<Link href={`/admin/users/${user.id}/edit`} />}>
            <PencilIcon />
            {t("edit")}
          </DropdownMenuItem>
        )}
        {allowed.resetPassword && (
          <DropdownMenuItem onClick={() => actions.requestReset(user)}>
            <KeyIcon />
            {t("resetPassword")}
          </DropdownMenuItem>
        )}
        {allowed.toggleStatus &&
          (user.status === "ACTIVE" ? (
            <DropdownMenuItem onClick={() => actions.requestDeactivate(user)}>
              <UserIcon />
              {t("deactivate")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => actions.activate(user)}>
              <UserIcon />
              {t("activate")}
            </DropdownMenuItem>
          ))}
        {allowed.unlock && (
          <DropdownMenuItem onClick={() => actions.unlock(user)}>
            <LockIcon />
            {t("unlock")}
          </DropdownMenuItem>
        )}
        {allowed.delete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => actions.requestDelete(user)}>
              <TrashBinIcon />
              {t("delete")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
