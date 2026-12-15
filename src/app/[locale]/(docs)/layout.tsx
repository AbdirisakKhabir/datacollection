import { setRequestLocale } from "next-intl/server";
import DocsShell from "@/components/docs/docs-shell";
import { pageUser } from "@/server/page-guard";
import { docsNav } from "@/server/docs";

/** The Documentation section's own layout (like a docs website): top bar, section menu, page. */
export default async function DocsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await pageUser();
  const nav = await docsNav();
  return <DocsShell nav={nav.map((s) => ({ slug: s.slug, title: s.title, pages: s.pages.map((p) => ({ slug: p.slug, title: p.title })) }))}>{children}</DocsShell>;
}
