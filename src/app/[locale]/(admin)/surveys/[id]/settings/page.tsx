import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyNav from "@/components/surveys/common/survey-nav";
import type { SurveySummary } from "@/components/surveys/common/types";
import SettingsForm from "@/components/surveys/settings-form";
import DetailsCard from "@/components/surveys/settings-form/details-card";
import { listCategories } from "@/server/services/survey-categories";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { getDraft } from "@/server/services/survey-drafts";
import { listRegions } from "@/server/services/regions";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveySettings") };
}

export default async function SurveySettingsPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const [tree, regions, categories] = await Promise.all([getDraft(user, id), listRegions(), listCategories({ includeInactive: true })]);
  const retry = tree.texts[tree.defaultLanguage]?.retry ?? "";
  const consent = tree.texts[tree.defaultLanguage]?.consent ?? "";
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.settings")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
      <div className="mb-6">
        <DetailsCard survey={serialize<SurveySummary>(survey)} categories={categories} />
      </div>
      <SettingsForm survey={serialize<SurveySummary>(survey)} regions={regions} retry={retry} consent={consent} />
    </>
  );
}
