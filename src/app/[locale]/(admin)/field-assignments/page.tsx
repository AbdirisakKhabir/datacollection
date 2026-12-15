import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import AssignmentsList from "@/components/field-work/assignments";
import { fieldPageOptions } from "@/server/services/field-assignments";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWork") };
}

export default async function FieldAssignmentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.view");
  if (!user) return <Forbidden />;
  const o = await fieldPageOptions(user);
  return <AssignmentsList surveys={o.surveys.map((s) => ({ id: s.id, name: `${s.code} ${s.title}` }))} agents={o.agents} regions={o.regions} />;
}
