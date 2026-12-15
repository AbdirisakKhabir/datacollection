import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyNav from "@/components/surveys/common/survey-nav";
import ShareSurvey from "@/components/surveys/share";
import type { ShareLinkRow } from "@/components/surveys/share/types";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { listRegions } from "@/server/services/regions";
import { listShareLinks } from "@/server/services/share-links";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyShare") };
}

export default async function SurveySharePage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("distributions.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const [links, regions] = await Promise.all([listShareLinks(user, id), listRegions()]);
  const t = await getTranslations("surveys");
  const allowedRegions = survey.regionTarget === "SELECTED" ? regions.filter((r) => survey.regions.some((s) => s.id === r.id)) : regions;

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.share")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code, href: `/surveys/${id}` }]} />
      <SurveyNav surveyId={id} />
      <ShareSurvey
        surveyId={id}
        title={survey.title}
        isLive={survey.status === "LIVE"}
        regions={allowedRegions}
        initial={serialize<ShareLinkRow[]>(links)}
      />
    </>
  );
}
