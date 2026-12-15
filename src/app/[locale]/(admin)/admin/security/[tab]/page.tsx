import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import AccessTab from "@/components/admin/security/access";
import AlertsTab from "@/components/admin/security/alerts";
import EmergencyTab from "@/components/admin/security/emergency";
import SessionsTab from "@/components/admin/security/sessions-tab";
import Forbidden from "@/components/common/forbidden";
import { can } from "@/server/authorize";
import { guardPage } from "@/server/page-guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("security") };
}

const TABS = { alerts: AlertsTab, sessions: SessionsTab, access: AccessTab, emergency: EmergencyTab } as const;

export default async function SecurityTabPage({ params }: { params: Promise<{ locale: string; tab: string }> }) {
  const { locale, tab } = await params;
  setRequestLocale(locale);
  if (!(tab in TABS)) notFound();
  const user = await guardPage("security.view");
  if (!user) return <Forbidden />;
  const Tab = TABS[tab as keyof typeof TABS];
  return <Tab canUpdate={can(user, "security.update")} superAdmin={user.role.isLocked} meId={user.id} />;
}
