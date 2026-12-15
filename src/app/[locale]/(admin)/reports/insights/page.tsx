import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import Forbidden from "@/components/common/forbidden";
import InsightsPage from "@/components/insights";
import { guardPage } from "@/server/page-guard";
import { reportSurveys } from "@/server/services/analysis-reports";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("insights") };
}

/** Reports › Data analysis and insights. */
export default async function InsightsRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  return <InsightsPage surveys={await reportSurveys(user)} />;
}
