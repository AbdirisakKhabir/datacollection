import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyResults from "@/components/results";
import type { ResultsMeta } from "@/components/results/types";
import SurveyNav from "@/components/surveys/common/survey-nav";
import { ConflictError } from "@/server/errors";
import { can } from "@/server/authorize";
import { scopeOf } from "@/server/analytics/countable";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { fieldAgentOptions } from "@/server/services/responses";
import { resultsSurvey } from "@/server/services/results";
import { surveyForPage } from "@/server/survey-page";
import { stripFormatting } from "@/server/survey-engine";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyResults") };
}

export default async function SurveyResultsPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("reports.view");
  if (!user) return <Forbidden />;
  const summary = await surveyForPage(user, id);
  const t = await getTranslations("surveys");
  const header = (
    <>
      <PageBreadcrumb pageTitle={t("nav.results")} items={[{ label: t("title"), href: "/surveys" }, { label: summary.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
    </>
  );

  const scope = scopeOf(user);
  const survey = await resultsSurvey(scope, id).catch((e: unknown) => {
    if (e instanceof ConflictError) return null;
    throw e;
  });
  if (!survey) {
    const tr = await getTranslations("results");
    return (
      <>
        {header}
        <p className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-white/3 dark:text-gray-400">{tr("notPublished")}</p>
      </>
    );
  }

  const [regions, agents] = await Promise.all([listRegions(), fieldAgentOptions(user, id)]);
  const visibleRegions = regions.filter((r) => scope.regionScope === "ALL" || scope.regionIds.includes(r.id));
  const meta: ResultsMeta = {
    surveyId: survey.id,
    code: survey.code,
    title: survey.title,
    status: survey.status,
    defaultLanguage: survey.defaultLanguage,
    questions: survey.merged.questions.map((q) => ({
      key: q.key,
      type: q.type,
      removed: q.removed,
      hasOther: q.options.some((o) => o.isOther),
      texts: Object.fromEntries(Object.entries(q.texts).map(([l, x]) => [l, stripFormatting(x?.text ?? "")])),
    })),
    regions: visibleRegions.map((r) => ({ id: r.id, name: r.name })),
    links: survey.shareLinks.map((l) => ({ id: l.id, name: l.name, source: l.source })),
    versions: survey.versions,
    agents,
    canExport: can(user, "reports.export"),
    canViewResponses: can(user, "responses.view"),
    canViewQuality: can(user, "data_quality.view"),
  };

  return (
    <>
      {header}
      <SurveyResults meta={meta} />
    </>
  );
}
