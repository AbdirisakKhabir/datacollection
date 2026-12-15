import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { RegionOption, RoleOption } from "@/components/admin/users/types";
import UserForm from "@/components/admin/users/user-form";
import { guardPage } from "@/server/page-guard";
import { getSetting } from "@/server/settings";
import { listRegions } from "@/server/services/regions";
import { roleOptions, rolePermissionMap } from "@/server/services/roles";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("newUser") };
}

export default async function NewUserPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  if (!(await guardPage("users.create"))) return <Forbidden />;

  const [roles, regions, rolePermissions, defaultLanguage] = await Promise.all([
    roleOptions(),
    listRegions(),
    rolePermissionMap(),
    getSetting("org.defaultLanguage"),
  ]);
  const t = await getTranslations("users");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("form.newTitle")}
        items={[{ label: t("title"), href: "/admin/users" }]}
      />
      <UserForm
        mode="create"
        roles={roles as RoleOption[]}
        regions={regions as RegionOption[]}
        rolePermissions={rolePermissions}
        defaultLanguage={defaultLanguage}
      />
    </>
  );
}
