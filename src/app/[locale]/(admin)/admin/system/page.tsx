import SystemPage from "@/components/admin/system";
import Forbidden from "@/components/common/forbidden";
import { serialize } from "@/lib/serialize";
import { guardPage } from "@/server/page-guard";
import { systemStatus } from "@/server/services/system-health";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("system") };
}

export default async function SystemRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await guardPage("settings.view"))) return <Forbidden />;
  const status = await systemStatus();
  return <SystemPage initial={serialize<typeof status>(status)} />;
}
