import GuideView from "@/components/help/guide-view";
import { loadGuide } from "@/server/guides";
import { pageUser } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("help") };
}

export default async function GuidePage({ params }: { params: Promise<{ locale: string; guide: string }> }) {
  const { locale, guide } = await params;
  setRequestLocale(locale);
  await pageUser();
  const g = await loadGuide(guide);
  if (!g) notFound();
  const t = await getTranslations("help");
  return <GuideView title={g.title || t(`guides.${g.slug}.title`)} html={g.html} headings={g.headings} crumb={t("title")} contents={t("contents")} />;
}
