import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import DocArticle from "@/components/docs/doc-article";
import { docNeighbours, docPage, docsNav } from "@/server/docs";

type Params = Promise<{ locale: string; slug?: string[] }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const page = await docPage((await params).slug ?? []);
  const t = await getTranslations("meta");
  return page ? { title: `${page.title} – ${t("docs")}`, description: page.description } : {};
}

export default async function DocsPage({ params }: { params: Params }) {
  const { locale, slug = [] } = await params;
  setRequestLocale(locale);
  const page = await docPage(slug);
  if (!page) notFound();
  const [nav, { prev, next }] = await Promise.all([docsNav(), docNeighbours(page.slug)]);
  const section = nav.find((s) => s.slug === page.section)!;
  return (
    <DocArticle
      page={{ slug: page.slug, title: page.title, description: page.description, audience: page.audience, html: page.html, headings: page.headings }}
      section={section.title}
      prev={prev ? { slug: prev.slug, title: prev.title } : null}
      next={next ? { slug: next.slug, title: next.title } : null}
    />
  );
}
