"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { fieldDb, getMeta, WAITING_STATES } from "@/field/db";
import { cn } from "@/utils";
import { useField } from "./context";

/** Agent name, sync status (green / yellow / red) and online state (spec §4.2). */
export default function TopBar({ name }: { name: string }) {
  const { t, online, syncing, go } = useField();
  const waiting = useLiveQuery(() => fieldDb().interviews.where("syncState").anyOf(WAITING_STATES).count(), [], 0);
  const attention = useLiveQuery(() => fieldDb().interviews.where("syncState").equals("NEEDS_ATTENTION").count(), [], 0);
  const lastResult = useLiveQuery(async () => (await fieldDb().syncLog.orderBy("id").last())?.result, []);
  const offset = useLiveQuery(() => getMeta<number>("clockOffsetSec"), []);
  const needsLogin = useLiveQuery(() => getMeta<boolean>("needsLogin"), []);

  const problem = attention > 0 || lastResult === "error" || needsLogin;
  const status = syncing ? t("status.syncing") : problem ? t("status.problem") : waiting > 0 ? t("status.waiting", { count: waiting }) : t("status.allSent");
  const tone = problem ? "bg-red-600 text-white" : waiting > 0 ? "bg-status-paused text-gray-900" : "bg-status-live text-white";

  return (
    <header className="sticky top-0 z-20 bg-white shadow-theme-xs">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-gray-900">{name}</p>
          <p className="flex items-center gap-1.5 text-sm text-gray-600">
            <span className={cn("size-2.5 rounded-full", online ? "bg-status-live" : "bg-gray-400")} aria-hidden />
            {online ? t("status.online") : t("status.offline")}
          </p>
        </div>
        <button type="button" onClick={() => go({ name: "sync" })} className={cn("min-h-10 rounded-full px-4 text-sm font-semibold", tone)} data-testid="sync-status">
          {status}
        </button>
      </div>
      {needsLogin && <p className="bg-red-50 px-4 py-2 text-center text-sm font-medium text-red-800">{t("status.needsLogin")}</p>}
      {offset != null && Math.abs(offset) > 600 && <p className="bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-900">{t("status.clockWrong")}</p>}
    </header>
  );
}
