import Forbidden from "@/components/common/forbidden";
import Overview from "@/components/dashboard/overview";
import { can } from "@/server/authorize";
import { guardPage } from "@/server/page-guard";
import AnalyticsDashboard from "@/components/dashboard/analytics";
import { listCategories } from "@/server/services/survey-categories";
import { listRegions, regionMap } from "@/server/services/regions";
import type { FeatureCollection } from "geojson";
import { recentActivity, respondentCount, roleCount, surveyCount, userStats } from "@/server/services/dashboard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("dashboard") };
}

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await guardPage("dashboard.view");
  if (!user) return <Forbidden />;

  const [users, surveys, respondents, roles, activity] = await Promise.all([
    can(user, "users.view") ? userStats().then((s) => s.total) : null,
    can(user, "surveys.view") ? surveyCount(user) : null,
    can(user, "responses.view") ? respondentCount(user) : null,
    can(user, "roles.view") ? roleCount() : null,
    can(user, "activity_log.view") ? recentActivity() : null,
  ]);

  const [categories, regions, geo] = await Promise.all([listCategories({ includeInactive: true }), listRegions(), regionMap()]);
  const myRegions = user.regionScope === "ALL" ? regions : regions.filter((r) => user.regionIds.includes(r.id));

  return (
    <Overview
      users={users}
      surveys={surveys}
      respondents={respondents}
      roles={roles}
      activity={activity}
      analytics={
        <AnalyticsDashboard
          categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          regions={myRegions.map((r) => ({ id: r.id, name: r.name }))}
          canViewQuality={can(user, "data_quality.view")}
          canViewResults={can(user, "reports.view")}
          regionMap={geo ? { geo: geo as FeatureCollection, codes: Object.fromEntries(regions.map((r) => [r.name, r.code])) } : null}
        />
      }
    />
  );
}
