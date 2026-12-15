"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb, getMeta, WAITING_STATES } from "@/field/db";
import BigButton from "./big-button";
import { useField } from "./context";
import Screen from "./screen";

/** Last sync, waiting, sent today, Sync now, Needs attention, the last 20 attempts (spec §4.4). */
export default function SyncScreen() {
  const { t, sync, syncing, online } = useField();
  const last = useLiveQuery(() => getMeta<string>("lastSyncAt"), []);
  const waiting = useLiveQuery(() => fieldDb().interviews.where("syncState").anyOf(WAITING_STATES).count(), [], 0);
  const today = new Date().toISOString().slice(0, 10);
  const sentToday = useLiveQuery(() => fieldDb().interviews.where("sentAt").aboveOrEqual(today).count(), [today], 0);
  const attention = useLiveQuery(() => fieldDb().interviews.where("syncState").equals("NEEDS_ATTENTION").toArray(), [], []);
  const logs = useLiveQuery(() => fieldDb().syncLog.orderBy("id").reverse().limit(20).toArray(), [], []);
  const fmt = (iso: string) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <Screen title={t("sync.title")}>
      <dl className="grid grid-cols-1 gap-2 rounded-2xl border-2 border-gray-200 bg-white p-4 text-base">
        <div className="flex justify-between"><dt>{t("sync.last")}</dt><dd className="font-semibold">{last ? fmt(last) : t("sync.never")}</dd></div>
        <div className="flex justify-between"><dt>{t("sync.waiting")}</dt><dd className="font-semibold" data-testid="waiting-count">{waiting}</dd></div>
        <div className="flex justify-between"><dt>{t("sync.sentToday")}</dt><dd className="font-semibold">{sentToday}</dd></div>
      </dl>
      <BigButton onClick={sync} disabled={syncing || !online}>
        {syncing ? t("status.syncing") : t("sync.now")}
      </BigButton>
      {attention.length > 0 && (
        <div className="space-y-2 rounded-2xl border-2 border-red-300 bg-red-50 p-4">
          <p className="text-base font-bold text-red-900">{t("sync.attention")}</p>
          <p className="text-sm text-red-900">{t("sync.attentionHint")}</p>
          <ul className="space-y-1 text-base">
            {attention.map((i) => (
              <li key={i.localId}>
                {fmt(i.startedAt)} — {i.syncError}
              </li>
            ))}
          </ul>
        </div>
      )}
      <h2 className="text-lg font-bold text-gray-900">{t("sync.log")}</h2>
      <ul className="divide-y divide-gray-200 rounded-2xl border-2 border-gray-200 bg-white text-base">
        {logs.map((l) => (
          <li key={l.id} className="flex justify-between gap-2 px-4 py-2">
            <span>{fmt(l.at)}</span>
            <span className="text-gray-700">
              {t(`sync.results.${l.result}`)} · {t("sync.sentCount", { sent: l.sent, refused: l.refused })}
            </span>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
