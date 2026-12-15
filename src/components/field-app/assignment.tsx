"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb } from "@/field/db";
import { canStart, newInterview, saveInterview } from "@/field/interviews";
import { formatDistance } from "@/shared/geo";
import { cn } from "@/utils";
import BigButton from "./big-button";
import { useField } from "./context";
import { phoneProgress } from "./home";
import Screen from "./screen";

const STATE_TONE: Record<string, string> = {
  SENT: "bg-status-live/15 text-status-live",
  QUEUED: "bg-status-paused/30 text-gray-900",
  SENDING: "bg-status-paused/30 text-gray-900",
  LOCAL: "bg-gray-100 text-gray-700",
  NEEDS_ATTENTION: "bg-red-100 text-red-800",
};

/** Instructions, progress, Start interview and this agent's interviews. */
export default function AssignmentScreen({ id }: { id: string }) {
  const { t, go } = useField();
  const a = useLiveQuery(() => fieldDb().assignments.get(id), [id]);
  const interviews = useLiveQuery(() => fieldDb().interviews.where("assignmentId").equals(id).reverse().sortBy("startedAt"), [id], []);
  const quota = useLiveQuery(async () => (a ? fieldDb().quotas.get([a.surveyId, a.regionId]) : undefined), [a?.surveyId, a?.regionId]);
  const survey = useLiveQuery(async () => (a?.versionId ? fieldDb().surveys.get(a.versionId) : undefined), [a?.versionId]);
  if (!a) return <Screen><p className="text-base text-gray-600">{t("loading")}</p></Screen>;

  const open = canStart(a) && Boolean(survey);
  const quotaFull = quota && quota.achieved >= quota.target;

  const start = async () => {
    if (!a.versionId) return;
    const i = await saveInterview(newInterview(a, a.versionId));
    go({ name: "interview", id: i.localId });
  };

  return (
    <Screen title={a.surveyTitle}>
      <div className="space-y-3 rounded-2xl border-2 border-gray-200 bg-white p-4 text-base">
        <p>
          <span className="font-semibold">{t("assignment.area")}:</span> {a.areaName}
          {a.area && ` (${t("assignment.within", { distance: formatDistance(a.area.radiusM) })})`}
        </p>
        <p>
          <span className="font-semibold">{t("assignment.dates")}:</span> {a.startDate} – {a.endDate}
        </p>
        <p>
          <span className="font-semibold">{t("assignment.target")}:</span> {t("home.progress", { done: Math.max(phoneProgress(interviews, a.id), a.completedCount), target: a.target })}
        </p>
        {a.instructions && (
          <div>
            <p className="font-semibold">{t("assignment.instructions")}</p>
            <p className="whitespace-pre-line text-gray-800">{a.instructions}</p>
          </div>
        )}
      </div>
      {quotaFull && <p className="rounded-xl bg-amber-50 p-3 text-base font-medium text-amber-900">{t("assignment.quotaFull")}</p>}
      {open ? (
        <BigButton onClick={start} className="min-h-14 text-lg">
          {t("assignment.start")}
        </BigButton>
      ) : (
        <p className="rounded-xl bg-gray-100 p-3 text-base text-gray-700">
          {a.surveyStatus !== "LIVE" || a.status === "COMPLETED" ? t("assignment.cantStart") : t("assignment.outsideDates", { start: a.startDate, end: a.endDate })}
        </p>
      )}
      <h2 className="pt-2 text-lg font-bold text-gray-900">{t("assignment.interviews")}</h2>
      {interviews.length === 0 ? (
        <p className="text-base text-gray-600">{t("assignment.noInterviews")}</p>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-2xl border-2 border-gray-200 bg-white">
          {interviews.map((i) => (
            <li key={i.localId}>
              <button type="button" disabled={i.outcome !== "DRAFT"} onClick={() => go({ name: "interview", id: i.localId })} className="flex w-full items-center gap-3 px-4 py-3 text-start">
                <span className="flex-1 text-base text-gray-900">
                  {new Date(i.startedAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {t(`assignment.outcomes.${i.outcome}`)}
                </span>
                <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", STATE_TONE[i.syncState])}>{t(`assignment.states.${i.syncState}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
