import { Link } from "@/i18n/navigation";
import { LockIcon } from "@/icons";
import { useTranslations } from "next-intl";

/** Friendly 403 page shown when the user may not view a page. */
export default function Forbidden() {
  const t = useTranslations("forbidden");

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center dark:border-gray-800 dark:bg-white/3">
      <span className="mb-6 flex size-16 items-center justify-center rounded-full bg-red-50 text-red-500 dark:bg-red-500/15">
        <LockIcon className="size-8" />
      </span>
      <h1 className="mb-2 text-xl font-semibold text-gray-800 dark:text-white/90">{t("title")}</h1>
      <p className="mb-8 max-w-md text-sm text-gray-500 dark:text-gray-400">{t("message")}</p>
      <Link
        href="/"
        className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-500 px-5 text-sm font-medium text-white shadow-theme-xs hover:bg-brand-600"
      >
        {t("back")}
      </Link>
    </div>
  );
}
