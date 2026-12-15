import PrimaryAnalysisReport from "@/components/analysis-reports/primary";
import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import { primaryAnalysisOptions } from "@/server/services/analysis-reports";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("primaryAnalysis") };
}

export default async function PrimaryAnalysisPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  return <PrimaryAnalysisReport options={await primaryAnalysisOptions(user)} />;
}
