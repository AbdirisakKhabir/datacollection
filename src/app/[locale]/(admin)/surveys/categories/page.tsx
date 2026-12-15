import Forbidden from "@/components/common/forbidden";
import SurveyCategories from "@/components/surveys/categories";
import type { CategoryRow } from "@/components/surveys/categories/types";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listCategories } from "@/server/services/survey-categories";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyCategories") };
}

export default async function SurveyCategoriesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await guardPage("surveys.view"))) return <Forbidden />;
  const categories = await listCategories({ includeInactive: true });
  return <SurveyCategories initial={serialize<CategoryRow[]>(categories)} />;
}
