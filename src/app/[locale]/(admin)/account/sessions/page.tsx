import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SessionList from "@/components/security/session-list";
import { pageUser } from "@/server/page-guard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("sessions") };
}

/** My sessions (Phase 7 §3.1): every signed-in user. */
export default async function MySessionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await pageUser();
  const t = await getTranslations("security.sessions");
  return (
    <>
      <PageBreadcrumb pageTitle={t("myTitle")} description={t("mySubtitle")} />
      <ComponentCard title={t("activeTitle")} desc={t("activeDesc")}>
        <SessionList mode="own" canEnd />
      </ComponentCard>
    </>
  );
}
