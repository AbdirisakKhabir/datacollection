import { Link } from "@/i18n/navigation";
import { ChevronRightIcon } from "@/icons";
import { useTranslations } from "next-intl";

interface Crumb {
  label: string;
  href?: string;
}

interface BreadcrumbProps {
  pageTitle: string;
  /** Crumbs between Home and the current page. */
  items?: Crumb[];
  /** Buttons shown on the right of the title. */
  actions?: React.ReactNode;
  description?: React.ReactNode;
}

export default function PageBreadcrumb({ pageTitle, items = [], actions, description }: BreadcrumbProps) {
  const t = useTranslations("common");

  return (
    <div className="mb-6 flex flex-col gap-3">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm">
          {[{ label: t("home"), href: "/" }, ...items].map((crumb) => (
            <li key={`${crumb.label}-${crumb.href}`} className="inline-flex items-center gap-1.5">
              {crumb.href ? (
                <Link
                  className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  href={crumb.href}
                >
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-gray-500 dark:text-gray-400">{crumb.label}</span>
              )}
              <ChevronRightIcon className="size-4 text-gray-400 rtl:rotate-180" />
            </li>
          ))}
          <li className="text-gray-800 dark:text-white/90">{pageTitle}</li>
        </ol>
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-800 dark:text-white/90">{pageTitle}</h2>
          {description && (
            <div className="mt-1 text-sm text-gray-500 dark:text-gray-400">{description}</div>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
    </div>
  );
}
