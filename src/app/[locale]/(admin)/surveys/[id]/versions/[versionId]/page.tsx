import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyBuilder from "@/components/survey-builder";
import SurveyNav from "@/components/surveys/common/survey-nav";
import type { DraftTree, SurveySummary } from "@/components/surveys/common/types";
import { serialize } from "@/lib/serialize";
import { NotFoundError } from "@/server/errors";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { getVersion } from "@/server/services/survey-versions";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyVersion") };
}

/** A version opened read-only in the builder. */
export default async function VersionPage({ params }: { params: Promise<{ locale: string; id: string; versionId: string }> }) {
  const { locale, id, versionId } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const tree = await getVersion(user, id, versionId).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  const regions = await listRegions();
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("versionShort", { n: tree.versionNo })}
        items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }, { label: t("nav.versions"), href: `/surveys/${id}/versions` }]}
      />
      <SurveyNav surveyId={id} />
      <Suspense>
        <SurveyBuilder key={tree.versionId} survey={serialize<SurveySummary>(survey)} tree={serialize<DraftTree>(tree)} regions={regions} />
      </Suspense>
    </>
  );
}
