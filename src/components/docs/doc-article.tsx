import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ArrowLeftIcon, ArrowRightIcon } from "@/icons";
import Toc from "./toc";
import type { NavPage, TocHeading } from "./types";

interface DocArticleProps {
  page: { slug: string; title: string; description: string; audience: string | null; html: string; headings: TocHeading[] };
  section: string;
  prev: NavPage | null;
  next: NavPage | null;
}

/** One documentation page: breadcrumb, content, previous/next, "On this page". */
export default async function DocArticle({ page, section, prev, next }: DocArticleProps) {
  const t = await getTranslations("docs");
  return (
    <div className="flex gap-10 px-4 py-10 lg:px-10">
      <article className="min-w-0 max-w-3xl flex-1">
        <p className="mb-2 text-sm font-medium text-brand-500 dark:text-brand-400">{section}</p>
        {page.description && <p className="mb-6 text-base text-gray-600 dark:text-gray-400">{page.description}</p>}
        {page.audience && <p className="mb-6 inline-block rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600 dark:bg-white/5 dark:text-gray-400">{t("audience", { who: t(`audiences.${page.audience}` as "audiences.all") })}</p>}
        {/* Our own Markdown, escaped before rendering (src/lib/markdown.ts). */}
        <div className="md-guide md-docs" dangerouslySetInnerHTML={{ __html: page.html }} />
        <nav aria-label={t("pager")} className="mt-12 grid grid-cols-1 gap-4 border-t border-gray-200 pt-6 sm:grid-cols-2 dark:border-gray-800">
          {prev ? (
            <Link href={`/docs/${prev.slug}`} className="group rounded-xl border border-gray-200 p-4 hover:border-brand-300 dark:border-gray-800">
              <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400"><ArrowLeftIcon className="size-3.5 rtl:rotate-180" />{t("previous")}</span>
              <span className="mt-1 block font-medium text-gray-900 group-hover:text-brand-600 dark:text-white/90">{prev.title}</span>
            </Link>
          ) : <span />}
          {next && (
            <Link href={`/docs/${next.slug}`} className="group rounded-xl border border-gray-200 p-4 text-end hover:border-brand-300 dark:border-gray-800">
              <span className="flex items-center justify-end gap-1 text-xs text-gray-500 dark:text-gray-400">{t("next")}<ArrowRightIcon className="size-3.5 rtl:rotate-180" /></span>
              <span className="mt-1 block font-medium text-gray-900 group-hover:text-brand-600 dark:text-white/90">{next.title}</span>
            </Link>
          )}
        </nav>
      </article>
      <aside className="sticky top-24 hidden h-fit w-56 shrink-0 xl:block">
        <Toc headings={page.headings} />
      </aside>
    </div>
  );
}
