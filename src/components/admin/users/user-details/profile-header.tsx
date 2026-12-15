"use client";

import UserAvatar from "@/components/common/user-avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PencilIcon } from "@/icons";
import { useTranslations } from "next-intl";
import StatusBadge from "../status-badge";
import type { UserDetailsData } from "../types";

interface ProfileHeaderProps {
  user: UserDetailsData;
  canEdit: boolean;
  actions?: React.ReactNode;
}

export default function ProfileHeader({ user, canEdit, actions }: ProfileHeaderProps) {
  const t = useTranslations("users.details");

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between lg:p-6 dark:border-gray-800 dark:bg-white/3">
      <div className="flex items-center gap-4">
        <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="xl" className="size-16" />
        <div>
          <h1 className="text-lg font-semibold text-gray-800 dark:text-white/90">{user.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge size="sm" color={user.role.isLocked ? "warning" : "primary"}>
              {user.role.name}
            </Badge>
            <StatusBadge status={user.status} />
            {user.mustChangePassword && (
              <Badge size="sm" color="info">
                {t("mustChange")}
              </Badge>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {canEdit && (
          <Link href={`/admin/users/${user.id}/edit`} className={buttonVariants()}>
            <PencilIcon className="size-5" />
            {t("edit")}
          </Link>
        )}
      </div>
    </div>
  );
}
