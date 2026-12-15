import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { Heading } from "@/lib/markdown";

interface GuideViewProps {
  title: string;
  html: string;
  headings: Heading[];
  crumb: string;
  contents: string;
}

/** A rendered guide with its table of contents (our own docs, escaped by renderMarkdown). */
export default function GuideView({ title, html, headings, crumb, contents }: GuideViewProps) {
  const toc = headings.filter((h) => h.level === 2);
  return (
    <>
      <PageBreadcrumb pageTitle={title} items={[{ label: crumb, href: "/help" }]} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        {toc.length > 2 && (
          <nav aria-label={contents} className="xl:order-2">
            <div className="rounded-2xl border border-gray-200 bg-white p-4 xl:sticky xl:top-24 dark:border-gray-800 dark:bg-white/3">
              <p className="mb-2 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">{contents}</p>
              <ul className="space-y-1 text-sm">
                {toc.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="text-gray-700 hover:text-brand-500 dark:text-gray-300 dark:hover:text-brand-400">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        )}
        <ComponentCard className={toc.length > 2 ? "xl:col-span-3" : "xl:col-span-4"}>
          <article className="md-guide" dangerouslySetInnerHTML={{ __html: html }} />
        </ComponentCard>
      </div>
    </>
  );
}
