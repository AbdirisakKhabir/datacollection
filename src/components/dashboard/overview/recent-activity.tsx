import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

interface RecentActivityProps {
  items: { id: string; userName: string; description: string; createdAt: Date }[];
}

export default function RecentActivity({ items }: RecentActivityProps) {
  const t = useTranslations("dashboard");

  return (
    <ComponentCard
      title={t("recentActivity")}
      action={
        <Link href="/admin/activity-log" className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400">
          {t("viewAll")}
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("noActivity")}</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm text-gray-800 dark:text-white/90">{item.description}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{item.userName}</p>
              </div>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                <DateTime value={item.createdAt} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </ComponentCard>
  );
}
