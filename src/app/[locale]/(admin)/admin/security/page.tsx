import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import SecurityOverview from "@/components/admin/security/overview";
import Forbidden from "@/components/common/forbidden";
import { serialize } from "@/lib/serialize";
import { can } from "@/server/authorize";
import { guardPage } from "@/server/page-guard";
import { overview } from "@/server/security/center";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("security") };
}

/** Administration › Security: the Security Center overview (Phase 7 §12.1). */
export default async function SecurityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await guardPage("security.view");
  if (!user) return <Forbidden />;
  const data = await overview();
  return <SecurityOverview initial={serialize<typeof data>(data)} canUpdate={can(user, "security.update")} />;
}
