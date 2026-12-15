import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Link } from "@/i18n/navigation";
import { GUIDES } from "@/server/guides";
import { pageUser } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("help") };
}

export default async function HelpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await pageUser();
  const t = await getTranslations("help");
  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {GUIDES.map((g) => (
          <Link key={g.slug} href={`/help/${g.slug}`} className="block">
            <ComponentCard title={t(`guides.${g.slug}.title`)} desc={t(`guides.${g.slug}.desc`)} className="h-full transition hover:border-brand-300 dark:hover:border-brand-500/40">
              <span className="text-sm font-medium text-brand-500 dark:text-brand-400">{t("open")}</span>
            </ComponentCard>
          </Link>
        ))}
      </div>
    </>
  );
}
