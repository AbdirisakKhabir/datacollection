import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ResponsesList from "@/components/responses/responses-list";
import ResponseSummary from "@/components/responses/summary";
import type { ResponseSummary as Summary } from "@/components/responses/types";
import SurveyNav from "@/components/surveys/common/survey-nav";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { fieldAgentOptions, responseSummary } from "@/server/services/responses";
import { db } from "@/server/db";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyResponses") };
}

export default async function SurveyResponsesPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("responses.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const [summary, regions, links, agents] = await Promise.all([
    responseSummary(user, { surveyId: id }),
    listRegions(),
    db.shareLink.findMany({ where: { surveyId: id }, select: { id: true, name: true }, orderBy: { createdAt: "asc" } }),
    fieldAgentOptions(user, id),
  ]);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.responses")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
      <div className="space-y-6">
        <ResponseSummary
          surveyId={id}
          initial={serialize<Summary>(summary)}
          responseLimit={survey.responseLimit}
          quotas={survey.quotas.map((q) => ({ region: q.region.name, target: q.target, achieved: q.achieved }))}
        />
        <ResponsesList
          surveyId={id}
          regions={survey.regionTarget === "SELECTED" ? survey.regions : regions}
          links={links}
          agents={agents}
        />
      </div>
    </>
  );
}
