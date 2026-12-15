import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { SurveyListResponse } from "@/components/surveys/common/types";
import SurveyList from "@/components/surveys/survey-list";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PlusIcon } from "@/icons";
import { flattenSearchParams, serialize } from "@/lib/serialize";
import { surveyListQuerySchema } from "@/lib/validation/survey";
import { can } from "@/server/authorize";
import { guardPage } from "@/server/page-guard";
import { listCategories } from "@/server/services/survey-categories";
import { listSurveys, surveyOwners } from "@/server/services/surveys";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveys") };
}

export default async function SurveysPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const flat = flattenSearchParams(await searchParams);
  // Date filters in the URL are plain days; the client converts them to UTC+3 bounds.
  const rest = Object.fromEntries(Object.entries(flat).filter(([k]) => k !== "dateFrom" && k !== "dateTo"));
  const [initial, owners, categories] = await Promise.all([
    listSurveys(user, surveyListQuerySchema.parse(rest)),
    surveyOwners(user),
    listCategories({ includeInactive: true }),
  ]);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        description={t("count", { count: initial.counts.ALL })}
        actions={
          can(user, "surveys.create") && (
            <Link href="/surveys/new" className={buttonVariants()}>
              <PlusIcon className="size-5" />
              {t("new")}
            </Link>
          )
        }
      />
      <SurveyList
        initial={serialize<SurveyListResponse>(initial)}
        initialQuery={flat.dateFrom || flat.dateTo ? "__refetch__" : new URLSearchParams(flat).toString()}
        owners={owners}
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
      />
    </>
  );
}
