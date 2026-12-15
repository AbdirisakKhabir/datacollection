import RolesPage from "@/components/admin/roles/roles-list/roles-page";
import type { RoleSummary } from "@/components/admin/roles/types";
import Forbidden from "@/components/common/forbidden";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listRoles } from "@/server/services/roles";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("roles") };
}

export default async function RolesRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  if (!(await guardPage("roles.view"))) return <Forbidden />;
  const roles = await listRoles();

  return <RolesPage initial={serialize<RoleSummary[]>(roles)} />;
}
