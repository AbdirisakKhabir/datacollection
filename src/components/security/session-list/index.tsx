"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";
import SessionTable from "./session-table";
import type { SessionListMode, SessionRow } from "./types";

interface SessionListProps {
  mode: SessionListMode;
  /** The user whose sessions are shown (mode "user"). */
  userId?: string;
  canEnd: boolean;
}

const urlFor = (mode: SessionListMode, userId?: string) => (mode === "own" ? "/api/account/sessions" : mode === "user" ? `/api/users/${userId}/sessions` : "/api/security/sessions?perPage=100");

/**
 * Active sessions (Phase 7 §3.1): device and browser, IP address, signed in,
 * last active, "This device". Ending another person's session asks for the
 * password first (step-up).
 */
export default function SessionList({ mode, userId, canEnd }: SessionListProps) {
  const t = useTranslations("security.sessions");
  const toast = useToast();
  const queryClient = useQueryClient();
  const key = ["sessions", mode, userId ?? ""];
  const { data = [], isLoading } = useQuery({ queryKey: key, queryFn: () => api<{ data: SessionRow[] }>(urlFor(mode, userId)).then((r) => r.data), refetchInterval: 60_000 });
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      setSelected([]);
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(null);
    }
  };

  const end = (r: SessionRow) =>
    run(
      r.id,
      () => (mode === "own" ? api(`/api/account/sessions/${r.id}`, { method: "DELETE" }) : mode === "user" ? api(`/api/users/${userId}/sessions/${r.id}`, { method: "DELETE" }) : api("/api/security/sessions/revoke", { method: "POST", body: { sessionIds: [r.id] } })),
      t("ended"),
    );

  const others = data.filter((r) => !r.current).length;

  return (
    <div className="space-y-4">
      {isLoading ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("loading")}</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>
      ) : (
        <SessionTable rows={data} mode={mode} canEnd={canEnd} busy={busy} selected={selected} onSelect={setSelected} onEnd={end} />
      )}
      <div className="flex flex-wrap gap-2">
        {mode === "own" && others > 0 && (
          <Button variant="outline" disabled={busy === "others"} onClick={() => run("others", () => api("/api/account/sessions/revoke-others", { method: "POST" }), t("endedOthers"))}>
            {t("signOutOthers")}
          </Button>
        )}
        {mode === "all" && canEnd && selected.length > 0 && (
          <Button variant="destructive" disabled={busy === "many"} onClick={() => run("many", () => api("/api/security/sessions/revoke", { method: "POST", body: { sessionIds: selected } }), t("endedMany", { count: selected.length }))}>
            {t("signOutSelected", { count: selected.length })}
          </Button>
        )}
      </div>
    </div>
  );
}
