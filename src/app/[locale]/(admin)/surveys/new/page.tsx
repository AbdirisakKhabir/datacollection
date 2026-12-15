import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import NewSurveyForm from "@/components/surveys/new-survey-form";
import { guardPage } from "@/server/page-guard";
import { listCategories } from "@/server/services/survey-categories";
import { copyableSurveys } from "@/server/services/surveys";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("newSurvey") };
}

export default async function NewSurveyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.create");
  if (!user) return <Forbidden />;

  // Surveys that can be copied (the ones this user can see).
  const [surveys, categories] = await Promise.all([copyableSurveys(user), listCategories()]);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("newForm.title")} items={[{ label: t("title"), href: "/surveys" }]} />
      <NewSurveyForm surveys={surveys} categories={categories} />
    </>
  );
}
