"use client";

import ComponentCard from "@/components/common/component-card";
import ScoreBadge from "@/components/results/question/score-badge";
import { Link } from "@/i18n/navigation";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { Surveys } from "./types";

/** Live surveys table, latest NPS and recently closed surveys. */
export default function LiveSurveys({ data, canViewResults }: { data: Surveys | undefined; canViewResults: boolean }) {
  const t = useTranslations("dashboard.analytics");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const all = [...(data?.live ?? [])].sort((a, b) => b.completed - a.completed);
  const live = all.slice(0, 10);
  const withNps = all.filter((s) => s.nps != null).slice(0, 6);
  const title = (s: { id: string; code: string; title: string }) =>
    canViewResults ? (
      <Link href={`/surveys/${s.id}/results`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">
        {s.title}
      </Link>
    ) : (
      <span className="font-medium text-gray-800 dark:text-white/90">{s.title}</span>
    );

  return (
    <div className="space-y-6">
      <ComponentCard
        title={t("liveTable")}
        desc={all.length > live.length ? t("topOf", { shown: live.length, total: all.length }) : undefined}
        action={
          all.length > live.length ? (
            <Link href="/surveys?status=LIVE" className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400">
              {t("allLive")}
            </Link>
          ) : null
        }
        bodyClassName="p-0 sm:p-0"
      >
        {live.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400">{t("noLive")}</p>
        ) : (
          <div className="relative overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {["survey", "completed", "target", "rate", "nps", "endsIn"].map((h) => (
                    <th key={h} className="px-4 py-3 text-start font-medium first:ps-6 last:pe-6">
                      {t(`cols.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {live.map((s) => {
                  const pct = s.target ? Math.min(100, Math.round((s.completed / s.target) * 100)) : null;
                  return (
                    <tr key={s.id}>
                      <td className="px-4 py-3 ps-6">
                        {title(s)}
                        <p className="text-xs text-gray-500 dark:text-gray-400">{s.code}</p>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{format.number(s.completed)}</td>
                      <td className="min-w-40 px-4 py-3">
                        {s.target ? (
                          <>
                            <p className="text-xs text-gray-500 dark:text-gray-400">{t("ofTarget", { target: format.number(s.target), pct: pct! })}</p>
                            <div className="mt-1 h-1.5 rounded-full bg-gray-100 dark:bg-white/5">
                              <div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-400">–</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums">{s.completionRate == null ? "–" : `${s.completionRate}%`}</td>
                      <td className="px-4 py-3">{s.nps == null ? <span className="text-gray-400">–</span> : <ScoreBadge kind="nps" value={s.nps} />}</td>
                      <td className="px-4 py-3 pe-6 text-gray-600 dark:text-gray-400">{s.endAt ? format.relativeTime(new Date(s.endAt), now) : t("noEnd")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ComponentCard>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("latestNps")}>
          {withNps.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("noNps")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {withNps.map((s) => (
                <div key={s.id} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                  <ScoreBadge kind="nps" value={s.nps} size="lg" />
                  <div className="min-w-0 text-sm">
                    <p className="truncate">{title(s)}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{t("npsAnswers", { n: s.npsN })}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ComponentCard>
        <ComponentCard title={t("recentlyClosed")}>
          {(data?.closed ?? []).length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("noClosed")}</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {data!.closed.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0">
                  <span className="min-w-0 truncate">{title(s)}</span>
                  <span className="shrink-0 text-gray-500 dark:text-gray-400">
                    {t("finalCount", { n: format.number(s.completed) })} · {format.dateTime(new Date(s.closedAt), { dateStyle: "medium" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ComponentCard>
      </div>
    </div>
  );
}
