import PrivacyPage from "@/components/admin/privacy";
import Forbidden from "@/components/common/forbidden";
import { guardPage } from "@/server/page-guard";
import { getSettings } from "@/server/settings";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("privacy") };
}

export default async function PrivacyRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await guardPage("responses.delete"))) return <Forbidden />;
  const s = await getSettings(["retention.phoneMonths", "retention.partialMonths", "retention.notificationDays"]);
  return <PrivacyPage retention={{ phoneMonths: s["retention.phoneMonths"], partialMonths: s["retention.partialMonths"], notificationDays: s["retention.notificationDays"] }} />;
}
