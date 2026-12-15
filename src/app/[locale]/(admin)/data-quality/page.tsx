import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import DataQuality from "@/components/data-quality";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { fieldAgentOptions, surveyOptions } from "@/server/services/responses";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("dataQuality") };
}

export default async function DataQualityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("data_quality.view");
  if (!user) return <Forbidden />;
  const [surveys, regions, agents] = await Promise.all([surveyOptions(user), listRegions(), fieldAgentOptions(user)]);
  const t = await getTranslations("dataQuality");

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <DataQuality surveys={surveys} regions={regions} agents={agents} />
    </>
  );
}
