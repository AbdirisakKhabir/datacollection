import PermissionMatrix from "@/components/admin/roles/permission-matrix";
import type { RoleDetails } from "@/components/admin/roles/types";
import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { serialize } from "@/lib/serialize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { getRole } from "@/server/services/roles";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("rolePermissions") };
}

export default async function RolePermissionsPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);

  if (!(await guardPage("roles.view"))) return <Forbidden />;

  const role = await getRole(id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const t = await getTranslations("roles");
  const tm = await getTranslations("meta");

  return (
    <>
      <PageBreadcrumb pageTitle={tm("rolePermissions")} items={[{ label: t("title"), href: "/admin/roles" }]} />
      {/* key: reset local matrix state when navigating between roles */}
      <PermissionMatrix key={role.id} role={serialize<RoleDetails>(role)} />
    </>
  );
}
