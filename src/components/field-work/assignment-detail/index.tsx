"use client";

import ActionLabel from "@/components/admin/activity-log/action-label";
import type { ActivityLogEntry } from "@/components/admin/activity-log/types";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import TrendLine from "@/components/charts/trend-line";
import { formatDuration, QualityBadge, ResponseStatusBadge } from "@/components/responses/status-badge";
import SummaryTile from "@/components/responses/summary/summary-tile";
import { buttonVariants } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { PencilIcon } from "@/icons";
import { useCan } from "@/lib/can";
import { useFormatter, useTranslations } from "next-intl";
import FieldMap from "../map";
import AssignmentStatusBadge from "../common/status-badge";
import type { AssignmentStatus } from "../common/types";

export interface AssignmentDetail {
  id: string;
  survey: { id: string; code: string; title: string; status: string };
  agent: { id: string; name: string };
  region: { id: string; name: string };
  areaName: string;
  area: { lat: number; lng: number; radiusM: number } | null;
  target: number;
  completedCount: number;
  startDate: string;
  endDate: string;
  gpsMode: string;
  instructions: string | null;
  status: AssignmentStatus;
  stats: { completed: number; refused: number; stopped: number; refusalRate: number | null; avgSeconds: number | null; flagged: number };
  perDay: { day: string; count: number }[];
  interviews: { id: string; number: number; status: "COMPLETED" | "IN_PROGRESS" | "ABANDONED" | "SCREENED_OUT"; qualityStatus: "OK" | "FLAGGED" | "APPROVED" | "REJECTED"; startedAt: string; durationSeconds: number | null; lat: number | null; lng: number | null; flags: number; stopReason: string | null }[];
}

/** Progress, refusals, per-day chart, map, interviews and activity (spec §12.3). */
export default function AssignmentDetailView({ a, activity, canViewResponses }: { a: AssignmentDetail; activity: ActivityLogEntry[]; canViewResponses: boolean }) {
  const t = useTranslations("fieldWork.detail");
  const tw = useTranslations("fieldWork");
  const format = useFormatter();
  const can = useCan();
  const router = useRouter();
  const pct = Math.min(100, Math.round((a.completedCount / a.target) * 100));
  const ref = (n: number) => `R-${String(n).padStart(6, "0")}`;

  return (
    <>
      <PageBreadcrumb
        pageTitle={`${a.agent.name} – ${a.areaName}`}
        items={[{ label: tw("title"), href: "/field-assignments" }]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {a.survey.code} {a.survey.title} · {a.region.name} · {a.startDate} – {a.endDate} <AssignmentStatusBadge status={a.status} />
          </span>
        }
        actions={
          can("field_assignments.update") &&
          a.status !== "CANCELLED" && (
            <Link href={`/field-assignments/${a.id}/edit`} className={buttonVariants({ variant: "outline" })}>
              <PencilIcon className="size-4" />
              {tw("actions.edit")}
            </Link>
          )
        }
      />
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <SummaryTile label={t("progress")} value={`${pct}%`} hint={tw("progress", { done: format.number(a.completedCount), target: format.number(a.target) })} />
          <SummaryTile label={t("refused")} value={format.number(a.stats.refused)} hint={a.stats.refusalRate == null ? undefined : t("refusalRate", { rate: a.stats.refusalRate })} />
          <SummaryTile label={t("stopped")} value={format.number(a.stats.stopped)} />
          <SummaryTile label={t("avgTime")} value={formatDuration(a.stats.avgSeconds)} />
          <SummaryTile label={t("flagged")} value={format.number(a.stats.flagged)} tone={a.stats.flagged ? "warning" : "default"} />
        </div>
        {a.instructions && (
          <ComponentCard title={t("instructions")}>
            <p className="text-sm whitespace-pre-line text-gray-700 dark:text-gray-300">{a.instructions}</p>
          </ComponentCard>
        )}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ComponentCard title={t("perDay")}>{a.perDay.length ? <TrendLine data={a.perDay.map((d) => ({ label: d.day, count: d.count }))} /> : <p className="text-sm text-gray-500">{t("none")}</p>}</ComponentCard>
          <ComponentCard title={t("map")} desc={t("mapLegend")}>
            <FieldMap
              points={a.interviews.filter((i) => i.lat != null).map((i) => ({ id: i.id, lat: i.lat!, lng: i.lng!, tone: i.qualityStatus === "REJECTED" ? "rejected" : i.qualityStatus === "FLAGGED" ? "flagged" : "ok", label: `${ref(i.number)} · ${format.dateTime(new Date(i.startedAt), { dateStyle: "medium", timeStyle: "short" })}` }))}
              areas={a.area ? [{ id: a.id, ...a.area, label: a.areaName }] : []}
              onPointClick={canViewResponses ? (id) => router.push(`/responses/${id}`) : undefined}
              height="20rem"
            />
          </ComponentCard>
        </div>
        <ComponentCard title={t("interviews")} bodyClassName="p-0 sm:p-0">
          {a.interviews.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-gray-500">{t("none")}</p>
          ) : (
            <div className="relative overflow-x-auto custom-scrollbar">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    {["response", "started", "status", "quality", "time", "gps"].map((h) => (
                      <th key={h} className="px-4 py-3 text-start font-medium first:ps-6 last:pe-6">{t(`cols.${h}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {a.interviews.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-2.5 ps-6 font-mono">{canViewResponses ? <Link href={`/responses/${i.id}`} className="text-brand-500 hover:text-brand-600">{ref(i.number)}</Link> : ref(i.number)}</td>
                      <td className="px-4 py-2.5"><DateTime value={i.startedAt} /></td>
                      <td className="px-4 py-2.5"><ResponseStatusBadge status={i.status} />{i.stopReason && <span className="ms-2 text-xs text-gray-500">{i.stopReason}</span>}</td>
                      <td className="px-4 py-2.5"><QualityBadge status={i.qualityStatus} />{i.flags > 0 && <span className="ms-1 text-xs text-amber-600">{i.flags}</span>}</td>
                      <td className="px-4 py-2.5">{formatDuration(i.durationSeconds)}</td>
                      <td className="px-4 py-2.5 pe-6 font-mono text-xs">{i.lat != null ? `${i.lat.toFixed(4)}, ${i.lng!.toFixed(4)}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ComponentCard>
        <ComponentCard title={t("activity")}>
          {activity.length === 0 ? (
            <p className="text-sm text-gray-500">{t("none")}</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {activity.map((e) => (
                <li key={e.id} className="flex flex-wrap justify-between gap-2 py-2.5 text-sm first:pt-0">
                  <span className="text-gray-800 dark:text-white/90">{e.description}</span>
                  <span className="text-xs text-gray-500">{e.userName} · <ActionLabel action={e.action} /> · <DateTime value={e.createdAt} /></span>
                </li>
              ))}
            </ul>
          )}
        </ComponentCard>
      </div>
    </>
  );
}
