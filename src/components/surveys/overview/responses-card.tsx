"use client";

import ComponentCard from "@/components/common/component-card";
import type { ResponseSummary } from "@/components/responses/types";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";

export interface TopLink {
  id: string;
  name: string;
  completes: number;
  starts: number;
}

interface ResponsesCardProps {
  surveyId: string;
  initial: ResponseSummary;
  responseLimit: number | null;
  topLinks: TopLink[];
}

/** Completed / started and the links that bring the most responses. Refreshes every 30 s. */
export default function ResponsesCard({ surveyId, initial, responseLimit, topLinks }: ResponsesCardProps) {
  const t = useTranslations("surveys.overview");
  const format = useFormatter();
  const { data = initial } = useQuery({
    queryKey: ["responses-summary", surveyId],
    queryFn: () => api<{ data: ResponseSummary }>(`/api/responses/summary?surveyId=${surveyId}`).then((r) => r.data),
    initialData: initial,
    refetchInterval: 30_000,
  });
  const pct = responseLimit ? Math.min(100, Math.round((data.completed / responseLimit) * 100)) : null;

  return (
    <ComponentCard
      title={t("responses")}
      action={
        <Link href={`/surveys/${surveyId}/responses`} className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400">
          {t("viewResponses")}
        </Link>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex items-end gap-6">
          <div>
            <p className="text-heading-six font-semibold text-gray-800 dark:text-white/90">{format.number(data.completed)}</p>
            <p className="text-gray-500 dark:text-gray-400">{responseLimit ? t("completedOf", { limit: format.number(responseLimit) }) : t("completed")}</p>
          </div>
          <div>
            <p className="text-lg font-medium text-gray-800 dark:text-white/90">{format.number(data.started)}</p>
            <p className="text-gray-500 dark:text-gray-400">{t("started")}</p>
          </div>
          <div>
            <p className="text-lg font-medium text-gray-800 dark:text-white/90">{data.completionRate}%</p>
            <p className="text-gray-500 dark:text-gray-400">{t("completionRate")}</p>
          </div>
        </div>
        {pct !== null && (
          <div className="h-2 rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("responses")}>
            <div className="h-2 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
          </div>
        )}
        {topLinks.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-gray-500 uppercase dark:text-gray-400">{t("topLinks")}</p>
            <ul className="space-y-1.5">
              {topLinks.map((l) => (
                <li key={l.id} className="flex justify-between gap-3">
                  <span className="truncate text-gray-700 dark:text-gray-300">{l.name}</span>
                  <span className="text-gray-500 dark:text-gray-400">{t("linkCompletes", { count: l.completes })}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </ComponentCard>
  );
}
