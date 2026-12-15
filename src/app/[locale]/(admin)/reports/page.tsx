import Forbidden from "@/components/common/forbidden";
import ReportsLibrary from "@/components/reports/library";
import { guardPage } from "@/server/page-guard";
import { mailConfigured } from "@/server/services/mailer";
import { activeUsers } from "@/server/services/report-pages";
import { isAdmin } from "@/server/services/reports";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("reports") };
}

export default async function ReportsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  return <ReportsLibrary me={user.id} isAdmin={isAdmin(user)} users={await activeUsers()} emailConfigured={await mailConfigured()} />;
}
