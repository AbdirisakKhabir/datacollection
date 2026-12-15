"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb, type FieldAssignmentLocal, type InterviewLocal } from "@/field/db";
import { canStart } from "@/field/interviews";
import { cn } from "@/utils";
import BigButton from "./big-button";
import { useField } from "./context";
import Screen from "./screen";

/** Interviews done on this phone for an assignment (sent + waiting). */
export function phoneProgress(interviews: InterviewLocal[], id: string) {
  return interviews.filter((i) => i.assignmentId === id && i.outcome === "COMPLETED").length;
}

function daysLeft(end: string) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  return Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000) + 1;
}

function Card({ a, done }: { a: FieldAssignmentLocal; done: number }) {
  const { t, go } = useField();
  // The server count includes other phones; show the larger of the two.
  const progress = Math.max(done, a.completedCount);
  const pct = Math.min(100, Math.round((progress / a.target) * 100));
  const reason = a.surveyStatus === "PAUSED" ? t("home.surveyPaused") : a.surveyStatus === "CLOSED" || a.surveyStatus === "ARCHIVED" ? t("home.surveyEnded") : a.status === "COMPLETED" ? t("home.completed") : null;
  const left = daysLeft(a.endDate);
  return (
    <button type="button" onClick={() => go({ name: "assignment", id: a.id })} className={cn("w-full rounded-2xl border-2 p-4 text-start", reason || !canStart(a) ? "border-gray-200 bg-gray-50 text-gray-500" : "border-gray-200 bg-white")}>
      <p className="text-lg font-bold text-gray-900">{a.surveyTitle}</p>
      <p className="text-base text-gray-700">{a.areaName}</p>
      <p className="text-sm text-gray-600">
        {a.startDate} – {a.endDate}
      </p>
      <div className="mt-3 h-3 rounded-full bg-gray-200">
        <div className="h-3 rounded-full bg-status-live" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-base">
        <span className="font-semibold text-gray-900">{t("home.progress", { done: progress, target: a.target })}</span>
        <span className="text-gray-700">{reason ?? (left > 0 ? t("home.daysLeft", { count: left }) : t("home.ended"))}</span>
      </div>
    </button>
  );
}

/** Home: assignment cards and unfinished interviews (spec §4.2). */
export default function Home() {
  const { t, go, sync, syncing } = useField();
  const assignments = useLiveQuery(() => fieldDb().assignments.toArray(), [], []);
  const interviews = useLiveQuery(() => fieldDb().interviews.toArray(), [], []);
  const drafts = interviews.filter((i) => i.outcome === "DRAFT");

  return (
    <Screen title={t("home.title")}>
      {drafts.length > 0 && (
        <div className="space-y-2 rounded-2xl border-2 border-status-paused bg-status-paused/10 p-4">
          <p className="text-base font-bold text-gray-900">{t("home.drafts")}</p>
          {drafts.map((d) => (
            <div key={d.localId} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-base text-gray-800">
                {assignments.find((a) => a.id === d.assignmentId)?.areaName ?? "—"} · {new Date(d.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
              <button type="button" className="min-h-12 rounded-xl bg-status-live px-4 text-base font-semibold text-white" onClick={() => go({ name: "interview", id: d.localId })}>
                {t("home.continue")}
              </button>
              <button
                type="button"
                className="min-h-12 rounded-xl border-2 border-gray-300 px-3 text-base font-semibold text-gray-800"
                onClick={async () => {
                  if (window.confirm(t("home.discardConfirm"))) await fieldDb().interviews.delete(d.localId);
                }}
              >
                {t("home.discard")}
              </button>
            </div>
          ))}
        </div>
      )}
      {assignments.length === 0 ? (
        <div className="space-y-3 py-6 text-center">
          <p className="text-base text-gray-700">{t("home.empty")}</p>
          <BigButton tone="secondary" disabled={syncing} onClick={sync}>
            {t("sync.now")}
          </BigButton>
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => (
            <Card key={a.id} a={a} done={phoneProgress(interviews, a.id)} />
          ))}
        </div>
      )}
    </Screen>
  );
}
