import SurveyReport from "@/components/analysis-reports/survey-report";
import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import { reportSurveys } from "@/server/services/analysis-reports";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyReport") };
}

export default async function SurveyReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  return <SurveyReport surveys={await reportSurveys(user)} />;
}
