import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import AssignmentForm from "@/components/field-work/assignment-form";
import { fieldPageOptions } from "@/server/services/field-assignments";
import { getSetting } from "@/server/settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWorkNew") };
}

export default async function NewAssignmentPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.create");
  if (!user) return <Forbidden />;
  const [o, gps] = await Promise.all([fieldPageOptions(user, true), getSetting("field.defaultGpsMode")]);
  return <AssignmentForm surveys={o.surveys} agents={o.agents} regions={o.regions} districts={o.districts} defaultGpsMode={gps} />;
}
