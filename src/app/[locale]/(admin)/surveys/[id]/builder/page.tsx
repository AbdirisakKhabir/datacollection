import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyBuilder from "@/components/survey-builder";
import SurveyNav from "@/components/surveys/common/survey-nav";
import type { DraftTree, SurveySummary } from "@/components/surveys/common/types";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { getDraft } from "@/server/services/survey-drafts";
import { listRegions } from "@/server/services/regions";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyBuilder") };
}

export default async function BuilderPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const [tree, regions] = await Promise.all([getDraft(user, id), listRegions()]);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.builder")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
      <Suspense>
        <SurveyBuilder key={tree.versionId} survey={serialize<SurveySummary>(survey)} tree={serialize<DraftTree>(tree)} regions={regions} />
      </Suspense>
    </>
  );
}
