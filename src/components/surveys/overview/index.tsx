"use client";

import ActionLabel from "@/components/admin/activity-log/action-label";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { PencilIcon, PlayIcon } from "@/icons";
import { useCan } from "@/lib/can";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState } from "react";
import ChannelIcons from "../common/channel-icons";
import SurveyStatusBadge from "../common/status-badge";
import type { SurveySummary } from "../common/types";
import { useSurveyActions } from "../common/use-survey-actions";
import PublishDialog from "../publish-dialog";
import type { ResponseSummary } from "@/components/responses/types";
import ResponsesCard, { type TopLink } from "./responses-card";

interface VersionRow {
  id: string;
  versionNo: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED";
  publishedAt: string | null;
  publishedBy: { name: string } | null;
  changeNote: string | null;
  questionCount: number;
}

interface OverviewProps {
  survey: SurveySummary;
  versions: VersionRow[];
  activity: ActivityLogEntry[];
  /** Null when the user can't view responses. */
  responses: { summary: ResponseSummary; topLinks: TopLink[] } | null;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-end text-gray-800 dark:text-white/90">{children}</dd>
    </div>
  );
}

export default function SurveyOverview({ survey, versions, activity, responses }: OverviewProps) {
  const t = useTranslations("surveys");
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const can = useCan();
  const { allowed, run, dialogs } = useSurveyActions();
  const [publishOpen, setPublishOpen] = useState(false);

  const start = survey.startAt ? new Date(survey.startAt) : null;
  const end = survey.endAt ? new Date(survey.endAt) : null;
  const scheduleLines: string[] = [];
  if (start) scheduleLines.push(start > now ? t("overview.startsIn", { when: format.relativeTime(start, now) }) : t("overview.started", { when: format.relativeTime(start, now) }));
  if (end) scheduleLines.push(end > now ? t("overview.endsIn", { when: format.relativeTime(end, now) }) : t("overview.ended", { when: format.relativeTime(end, now) }));

  const canPublish = can("surveys.publish") && survey.status !== "ARCHIVED" && (Boolean(survey.draft) || (survey.status === "DRAFT" && Boolean(survey.currentVersion)));
  const actions = allowed(survey);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-5 lg:flex-row lg:items-center lg:justify-between dark:border-gray-800 dark:bg-white/3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold text-gray-800 dark:text-white/90">{survey.title}</h1>
            <SurveyStatusBadge status={survey.status} />
          </div>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            <span className="font-mono">{survey.code}</span>
            {survey.category && ` · ${survey.category.name}`} · {t("overview.owner")}: {survey.createdBy.name}
          </p>
          {survey.description && <p className="mt-2 max-w-2xl text-sm text-gray-600 dark:text-gray-300">{survey.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/surveys/${survey.id}/builder`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <PencilIcon className="size-4" />
            {t("actions.edit")}
          </Link>
          <Link href={`/surveys/${survey.id}/builder?preview=1`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <PlayIcon className="size-4" />
            {t("actions.preview")}
          </Link>
          {actions
            .filter((a) => a !== "delete")
            .map((a) => (
              <Button key={a} variant={a === "archive" ? "ghost" : "outline"} size="sm" onClick={() => run(a, survey)}>
                {t(`actions.${a}`)}
              </Button>
            ))}
          {canPublish && (
            <Button size="sm" onClick={() => setPublishOpen(true)}>
              {t("actions.publish")}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ComponentCard title={t("overview.version")}>
          {survey.currentVersion ? (
            <div className="space-y-1 text-sm">
              <p className="text-title-sm font-semibold text-gray-800 dark:text-white/90">{t("versionShort", { n: survey.currentVersion.versionNo })}</p>
              {survey.currentVersion.publishedAt && (
                <p className="text-gray-500 dark:text-gray-400">
                  {t("overview.publishedOn", {
                    date: format.dateTime(new Date(survey.currentVersion.publishedAt), { dateStyle: "medium" }),
                    name: survey.currentVersion.publishedBy?.name ?? "—",
                  })}
                </p>
              )}
              <p className="text-gray-500 dark:text-gray-400">{t("overview.questions", { count: survey.currentVersion.questionCount })}</p>
            </div>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.noVersion")}</p>
          )}
          {survey.draft && survey.currentVersion && (
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("overview.draftPending", { n: survey.draft.versionNo })}</p>
          )}
        </ComponentCard>

        <ComponentCard title={t("overview.schedule")}>
          {scheduleLines.length ? (
            <div className="space-y-1 text-sm">
              {scheduleLines.map((l) => (
                <p key={l} className="font-medium text-gray-800 dark:text-white/90">{l}</p>
              ))}
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {start ? <DateTime value={start} /> : t("startOnPublish")} → {end ? <DateTime value={end} /> : t("noEnd")}
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.noSchedule")}</p>
          )}
        </ComponentCard>

        <ComponentCard title={t("overview.channels")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("overview.channels")}><ChannelIcons channels={survey.channels} className="justify-end" /></Row>
            <Row label={t("overview.regions")}>{survey.regionTarget === "ALL" ? t("overview.allRegions") : survey.regions.map((r) => r.name).join(", ")}</Row>
          </dl>
        </ComponentCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComponentCard title={t("overview.quotas")}>
          {survey.quotas.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.noQuotas")}</p>
          ) : (
            <ul className="space-y-3">
              {survey.quotas.map((q) => {
                const pct = Math.min(100, Math.round((q.achieved / q.target) * 100));
                return (
                  <li key={q.regionId}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-gray-700 dark:text-gray-300">{q.region.name}</span>
                      <span className="text-gray-500 dark:text-gray-400">{t("overview.quotaOf", { achieved: q.achieved, target: q.target })}</span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 dark:bg-white/5" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={q.region.name}>
                      <div className="h-2 rounded-full bg-status-live" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ComponentCard>
        {responses && <ResponsesCard surveyId={survey.id} initial={responses.summary} responseLimit={survey.responseLimit} topLinks={responses.topLinks} />}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComponentCard
          title={t("overview.versions")}
          action={<Link href={`/surveys/${survey.id}/versions`} className="text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400">{t("overview.allVersions")}</Link>}
        >
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {versions.slice(0, 5).map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0">
                <span className="flex items-center gap-2">
                  <Link href={`/surveys/${survey.id}/versions/${v.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{t("versionShort", { n: v.versionNo })}</Link>
                  <Badge size="sm" color={v.status === "PUBLISHED" ? "success" : v.status === "DRAFT" ? "warning" : "gray"}>{t(`versionsPage.vstatus.${v.status}`)}</Badge>
                </span>
                <span className="truncate text-xs text-gray-500 dark:text-gray-400">{v.changeNote ?? (v.publishedAt ? <DateTime value={v.publishedAt} /> : "")}</span>
              </li>
            ))}
          </ul>
        </ComponentCard>
        <ComponentCard title={t("overview.activity")}>
          {activity.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.noActivity")}</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 first:pt-0">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-800 dark:text-white/90">{a.description}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">{a.userName} · <ActionLabel action={a.action} /></p>
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400"><DateTime value={a.createdAt} /></span>
                </li>
              ))}
            </ul>
          )}
        </ComponentCard>
      </div>

      {dialogs}
      {canPublish && (
        <PublishDialog open={publishOpen} onOpenChange={setPublishOpen} survey={survey} questionCount={survey.currentVersion?.questionCount ?? 0} />
      )}
    </div>
  );
}
