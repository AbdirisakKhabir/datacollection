import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import type { UserDetailsData } from "@/components/admin/users/types";
import UserDetails from "@/components/admin/users/user-details";
import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { serialize } from "@/lib/serialize";
import { can } from "@/server/authorize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { recentActivityForUser } from "@/server/services/activity-log";
import { rolePermissionMap } from "@/server/services/roles";
import { getUser } from "@/server/services/users";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("userDetails") };
}

export default async function UserDetailsPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const viewer = await guardPage("users.view");
  if (!viewer) return <Forbidden />;

  const user = await getUser(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const [permissionMap, activity] = await Promise.all([
    rolePermissionMap(),
    can(viewer, "activity_log.view") ? recentActivityForUser(id) : null,
  ]);
  const t = await getTranslations("users");
  const tm = await getTranslations("meta");

  return (
    <>
      <PageBreadcrumb pageTitle={tm("userDetails")} items={[{ label: t("title"), href: "/admin/users" }]} />
      <UserDetails
        user={serialize<UserDetailsData>(user)}
        permissions={permissionMap[user.role.id] ?? []}
        activity={activity ? serialize<ActivityLogEntry[]>(activity) : null}
      />
    </>
  );
}
