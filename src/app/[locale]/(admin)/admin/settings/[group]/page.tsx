import SettingsPage from "@/components/admin/settings";
import type { GroupData } from "@/components/admin/settings/types";
import Forbidden from "@/components/common/forbidden";
import { can } from "@/server/authorize";
import { logoUrl } from "@/server/branding";
import { guardPage } from "@/server/page-guard";
import { listRoles } from "@/server/services/roles";
import { canEditGroup, readGroup } from "@/server/settings";
import { SETTING_GROUPS, SUPER_ADMIN_GROUPS, type SettingGroup } from "@/server/settings/registry";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("settings") };
}

export default async function SettingsGroupPage({ params }: { params: Promise<{ locale: string; group: string }> }) {
  const { locale, group } = await params;
  setRequestLocale(locale);
  const user = await guardPage("settings.view");
  if (!user) return <Forbidden />;
  if (!(SETTING_GROUPS as readonly string[]).includes(group)) notFound();
  const g = group as SettingGroup;
  const [items, roles, logo] = await Promise.all([readGroup(g), g === "security" ? listRoles() : Promise.resolve([]), logoUrl()]);
  const initial: GroupData = { group: g, items, canEdit: can(user, "settings.update") && canEditGroup(user, g), options: { roles: roles.map((r) => r.name) } };
  return <SettingsPage key={g} groups={SETTING_GROUPS} locked={SUPER_ADMIN_GROUPS} initial={initial} me={{ email: user.email }} logoUrl={logo} />;
}
