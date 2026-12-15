import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { RegionOption, RoleOption, UserDetailsData } from "@/components/admin/users/types";
import UserForm from "@/components/admin/users/user-form";
import { serialize } from "@/lib/serialize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { roleOptions, rolePermissionMap } from "@/server/services/roles";
import { getUser } from "@/server/services/users";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("editUser") };
}

export default async function EditUserPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  const viewer = await guardPage("users.update");
  if (!viewer) return <Forbidden />;

  const user = await getUser(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  // Only a Super Admin may edit a Super Admin account.
  if (user.role.isLocked && !viewer.role.isLocked) return <Forbidden />;

  const [roles, regions, rolePermissions] = await Promise.all([
    roleOptions(),
    listRegions(),
    rolePermissionMap(),
  ]);
  const t = await getTranslations("users");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("form.editTitle", { name: user.name })}
        items={[
          { label: t("title"), href: "/admin/users" },
          { label: user.name, href: `/admin/users/${user.id}` },
        ]}
      />
      <UserForm
        mode="edit"
        user={serialize<UserDetailsData>(user)}
        roles={roles as RoleOption[]}
        regions={regions as RegionOption[]}
        rolePermissions={rolePermissions}
      />
    </>
  );
}
