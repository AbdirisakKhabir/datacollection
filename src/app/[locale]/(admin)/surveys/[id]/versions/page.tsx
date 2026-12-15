import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyNav from "@/components/surveys/common/survey-nav";
import VersionsList, { type VersionRow } from "@/components/surveys/versions";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listVersions } from "@/server/services/survey-versions";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyVersions") };
}

export default async function VersionsPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const versions = await listVersions(user, id);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.versions")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
      <VersionsList surveyId={id} versions={serialize<VersionRow[]>(versions)} language={survey.defaultLanguage} archived={survey.status === "ARCHIVED"} />
    </>
  );
}
