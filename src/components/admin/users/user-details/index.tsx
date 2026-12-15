"use client";

import PermissionSummary from "@/components/admin/roles/permission-summary";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "@/i18n/navigation";
import { useCan, useCurrentUser } from "@/lib/can";
import SessionList from "@/components/security/session-list";
import { useTranslations } from "next-intl";
import RowActions from "../users-list/row-actions";
import type { UserDetailsData } from "../types";
import { useUserActions } from "../use-user-actions";
import ActivityTab from "./activity-tab";
import InfoCard from "./info-card";
import ProfileHeader from "./profile-header";

interface UserDetailsProps {
  user: UserDetailsData;
  permissions: string[];
  activity: ActivityLogEntry[] | null;
}

export default function UserDetails({ user, permissions, activity }: UserDetailsProps) {
  const t = useTranslations("users");
  const router = useRouter();
  const { actions, allowed, dialogs } = useUserActions({
    onDeleted: () => router.push("/admin/users"),
    onChanged: () => router.refresh(),
  });
  const can = allowed(user);
  const me = useCurrentUser();
  const canDo = useCan();

  return (
    <div className="space-y-6">
      <ProfileHeader
        user={user}
        canEdit={can.edit}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RowActions user={user} actions={actions} allowed={{ ...can, edit: false }} />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="xl:col-span-2">
          <InfoCard user={user} />
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 xl:col-span-3 dark:border-gray-800 dark:bg-white/3">
          <Tabs defaultValue="permissions">
            <TabsList variant="line">
              <TabsTrigger value="permissions">{t("details.permissionsTab")}</TabsTrigger>
              {activity && <TabsTrigger value="activity">{t("details.activityTab")}</TabsTrigger>}
              {canDo("security.view") && <TabsTrigger value="sessions">{t("details.sessionsTab")}</TabsTrigger>}
            </TabsList>
            <TabsContent value="permissions" className="pt-2">
              <PermissionSummary
                permissions={permissions}
                isLocked={user.role.isLocked}
                emptyText={t("roleSheet.empty")}
              />
            </TabsContent>
            {activity && (
              <TabsContent value="activity" className="pt-2">
                <ActivityTab userId={user.id} entries={activity} />
              </TabsContent>
            )}
            {canDo("security.view") && (
              <TabsContent value="sessions" className="pt-2">
                <SessionList mode="user" userId={user.id} canEnd={canDo("security.update") && user.id !== me.id} />
              </TabsContent>
            )}
          </Tabs>
        </div>
      </div>
      {dialogs}
    </div>
  );
}
