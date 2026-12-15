import ResponseReport from "@/components/analysis-reports/response-report";
import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { fieldAgentOptions, surveyOptions } from "@/server/services/responses";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("responseReport") };
}

export default async function ResponseReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  const [surveys, regions, agents] = await Promise.all([surveyOptions(user), listRegions(), fieldAgentOptions(user)]);
  return <ResponseReport surveys={surveys} regions={regions} agents={agents} />;
}
