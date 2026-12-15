import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import Forbidden from "@/components/common/forbidden";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SurveyNav from "@/components/surveys/common/survey-nav";
import type { SurveySummary } from "@/components/surveys/common/types";
import SurveyOverview from "@/components/surveys/overview";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { recentActivityForSubject } from "@/server/services/activity-log";
import { listVersions } from "@/server/services/survey-versions";
import { can } from "@/server/authorize";
import { db } from "@/server/db";
import { responseSummary } from "@/server/services/responses";
import type { ResponseSummary } from "@/components/responses/types";
import { surveyForPage } from "@/server/survey-page";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("surveyOverview") };
}

export default async function SurveyOverviewPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("surveys.view");
  if (!user) return <Forbidden />;

  const survey = await surveyForPage(user, id);
  const [versions, activity, responses] = await Promise.all([
    listVersions(user, id),
    recentActivityForSubject("Survey", id),
    can(user, "responses.view")
      ? Promise.all([
          responseSummary(user, { surveyId: id }),
          db.shareLink.findMany({
            where: { surveyId: id, completes: { gt: 0 } },
            select: { id: true, name: true, completes: true, starts: true },
            orderBy: { completes: "desc" },
            take: 3,
          }),
        ]).then(([summary, topLinks]) => ({ summary: serialize<ResponseSummary>(summary), topLinks }))
      : null,
  ]);
  const t = await getTranslations("surveys");

  return (
    <>
      <PageBreadcrumb pageTitle={t("nav.overview")} items={[{ label: t("title"), href: "/surveys" }, { label: survey.code }]} />
      <SurveyNav surveyId={id} />
      <SurveyOverview
        survey={serialize<SurveySummary>(survey)}
        versions={serialize(versions)}
        activity={serialize<ActivityLogEntry[]>(activity)}
        responses={responses}
      />
    </>
  );
}
