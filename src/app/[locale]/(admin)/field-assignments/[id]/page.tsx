import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import AssignmentDetailView, { type AssignmentDetail } from "@/components/field-work/assignment-detail";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import { serialize } from "@/lib/serialize";
import { can } from "@/server/authorize";
import { NotFoundError } from "@/server/errors";
import { assignmentActivity, getAssignment } from "@/server/services/field-assignments";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWorkAssignment") };
}

export default async function AssignmentPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.view");
  if (!user) return <Forbidden />;
  const [a, activity] = await Promise.all([
    getAssignment(user, id).catch((e: unknown) => {
      if (e instanceof NotFoundError) notFound();
      throw e;
    }),
    assignmentActivity(id),
  ]);
  return <AssignmentDetailView a={serialize<AssignmentDetail>(a)} activity={serialize<ActivityLogEntry[]>(activity)} canViewResponses={can(user, "responses.view")} />;
}
