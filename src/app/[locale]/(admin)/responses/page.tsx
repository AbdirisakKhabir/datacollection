import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ResponsesList from "@/components/responses/responses-list";
import ResponseSummary from "@/components/responses/summary";
import type { ResponseSummary as Summary } from "@/components/responses/types";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { fieldAgentOptions, responseSummary, surveyOptions } from "@/server/services/responses";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("responses") };
}

export default async function ResponsesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("responses.view");
  if (!user) return <Forbidden />;
  const [surveys, regions, summary, agents] = await Promise.all([surveyOptions(user), listRegions(), responseSummary(user, {}), fieldAgentOptions(user)]);
  const t = await getTranslations("responses");

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <div className="space-y-6">
        <ResponseSummary initial={serialize<Summary>(summary)} />
        <ResponsesList surveys={surveys} regions={regions} agents={agents} />
      </div>
    </>
  );
}
