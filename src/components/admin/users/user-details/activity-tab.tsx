"use client";

import ActionLabel from "@/components/admin/activity-log/action-label";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import { DateTime } from "@/components/common/date-time";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

export default function ActivityTab({ userId, entries }: { userId: string; entries: ActivityLogEntry[] }) {
  const t = useTranslations("users.details");

  return (
    <div className="space-y-4">
      {entries.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("noActivity")}</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="text-sm text-gray-800 dark:text-white/90">{e.description}</p>
                <p className="text-xs">
                  <ActionLabel action={e.action} />
                </p>
              </div>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                <DateTime value={e.createdAt} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link
        href={`/admin/activity-log?userId=${userId}`}
        className="inline-block text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400"
      >
        {t("fullLog")}
      </Link>
    </div>
  );
}
