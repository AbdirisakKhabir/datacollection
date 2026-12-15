import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import FieldMapPage from "@/components/field-work/map-page";
import { can } from "@/server/authorize";
import { fieldPageOptions } from "@/server/services/field-assignments";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWorkMap") };
}

export default async function FieldMapRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.view");
  if (!user) return <Forbidden />;
  const o = await fieldPageOptions(user);
  return <FieldMapPage surveys={o.surveys.map((s) => ({ id: s.id, name: `${s.code} ${s.title}` }))} agents={o.agents} regions={o.regions} districts={o.districts} canViewResponses={can(user, "responses.view")} />;
}
