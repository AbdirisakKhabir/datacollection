import ActivityLog from "@/components/admin/activity-log";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import type { Paginated } from "@/components/admin/users/types";
import Forbidden from "@/components/common/forbidden";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { activityLogUsers, listActivityLogs } from "@/server/services/activity-log";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("activityLog") };
}

export default async function ActivityLogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  if (!(await guardPage("activity_log.view"))) return <Forbidden />;

  // First page, unfiltered. Filtered views load on the client.
  const [initial, users] = await Promise.all([
    listActivityLogs({ page: 1, perPage: 25 }),
    activityLogUsers(),
  ]);

  return <ActivityLog initial={serialize<Paginated<ActivityLogEntry>>(initial)} users={users} />;
}
