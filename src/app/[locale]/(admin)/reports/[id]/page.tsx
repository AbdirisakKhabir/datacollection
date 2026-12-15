import Forbidden from "@/components/common/forbidden";
import ReportBuilder from "@/components/reports/builder";
import type { ReportRow } from "@/components/reports/types";
import { serialize } from "@/lib/serialize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { activeUsers, builderSurveys } from "@/server/services/report-pages";
import { getReport, isAdmin } from "@/server/services/reports";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("report") };
}

export default async function ReportPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  const report = await getReport(user, id).catch((e: unknown) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const [surveys, users] = await Promise.all([builderSurveys(user), activeUsers()]);
  return <ReportBuilder surveys={surveys} initial={serialize<ReportRow>(report)} preset={{}} users={users} isAdmin={isAdmin(user)} />;
}
