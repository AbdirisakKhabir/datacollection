import Image from "next/image";
import { useTranslations } from "next-intl";
import FormattedText from "../formatted-text";

interface FormHeaderProps {
  intro: string | null;
  page: number;
  pageCount: number;
  showRequiredNote: boolean;
}

/** Top card: green stripe, logo, intro and page progress. */
export default function FormHeader({ intro, page, pageCount, showRequiredNote }: FormHeaderProps) {
  const t = useTranslations("surveys.webForm");
  return (
    <header className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      <div className="h-2.5 bg-status-live" />
      <div className="space-y-3 p-6">
        <Image src="/api/branding/logo" alt="Telesom" width={390} height={215} unoptimized className="h-14 w-auto" />
        {intro && (
          <p className="text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">
            <FormattedText text={intro} />
          </p>
        )}
        {pageCount > 1 && (
          <div>
            <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">{t("pageOf", { n: page + 1, total: pageCount })}</p>
            <div className="h-1.5 rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={page + 1} aria-valuemin={1} aria-valuemax={pageCount}>
              <div className="h-1.5 rounded-full bg-status-live transition-all" style={{ width: `${((page + 1) / pageCount) * 100}%` }} />
            </div>
          </div>
        )}
      </div>
      {showRequiredNote && (
        <p className="border-t border-gray-100 px-6 py-3 text-xs text-red-600 dark:border-gray-800">{t("requiredNote")}</p>
      )}
    </header>
  );
}
