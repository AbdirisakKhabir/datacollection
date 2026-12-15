import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import DevicesPage from "@/components/field-work/devices";
import { FIELD_APP_VERSION } from "@/field/version";
import { openAssignmentLabels } from "@/server/services/field-assignments";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("fieldWorkDevices") };
}

export default async function FieldDevicesRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("field_assignments.view");
  if (!user) return <Forbidden />;
  return <DevicesPage currentVersion={FIELD_APP_VERSION} assignments={await openAssignmentLabels(user)} />;
}
