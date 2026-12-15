import Forbidden from "@/components/common/forbidden";
import ReportBuilder from "@/components/reports/builder";
import { guardPage } from "@/server/page-guard";
import { activeUsers, builderSurveys } from "@/server/services/report-pages";
import { isAdmin } from "@/server/services/reports";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("newReport") };
}

export default async function NewReportPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ surveyId?: string; question?: string; crosstab?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.export");
  if (!user) return <Forbidden />;
  const [surveys, users, preset] = await Promise.all([builderSurveys(user), activeUsers(), searchParams]);
  return <ReportBuilder surveys={surveys} initial={null} preset={preset} users={users} isAdmin={isAdmin(user)} />;
}
