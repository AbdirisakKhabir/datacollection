"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";

interface RoutineRow {
  task: string;
  everyDays: number;
  who: string;
  lastDoneAt: string | null;
  lastBy: string | null;
  note: string | null;
  dueAt: string | null;
  overdue: boolean;
}

/** The regular security routine (Phase 7 §12.3): when each task was last done. */
export default function RoutineCard({ canUpdate }: { canUpdate: boolean }) {
  const t = useTranslations("security.center.routine");
  const tt = useTranslations("security.routine.tasks");
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["security-tasks"], queryFn: () => api<{ data: RoutineRow[] }>("/api/security/tasks").then((r) => r.data) });
  const [task, setTask] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await api("/api/security/tasks", { method: "POST", body: { task, note: note.trim() || null } });
      toast.success(t("saved"));
      setTask(null);
      setNote("");
      await queryClient.invalidateQueries({ queryKey: ["security-tasks"] });
      await queryClient.invalidateQueries({ queryKey: ["security-overview"] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {data.map((r) => (
          <li key={r.task} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-800 dark:text-white/90">{tt(r.task as "access_review")}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {t("every", { days: r.everyDays })} · {t(`who.${r.who}` as "who.system_admin")}
                {r.lastDoneAt ? (
                  <>
                    {" · "}
                    {t("lastDone")} <DateTime value={r.lastDoneAt} />
                    {r.lastBy ? ` (${r.lastBy})` : ""}
                  </>
                ) : (
                  ` · ${t("never")}`
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge size="sm" color={r.overdue ? "warning" : "success"}>{r.overdue ? t("due") : t("upToDate")}</Badge>
              {canUpdate && (
                <Button size="xs" variant="outline" onClick={() => setTask(r.task)}>
                  {t("markDone")}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(task)} onOpenChange={(o) => !o && setTask(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{task ? tt(task as "access_review") : ""}</DialogTitle>
            <DialogDescription>{t("noteHelp")}</DialogDescription>
          </DialogHeader>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder={t("notePlaceholder")} />
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button variant="outline" onClick={() => setTask(null)}>{t("cancel")}</Button>
            <Button disabled={busy} onClick={save}>{t("markDone")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ComponentCard>
  );
}
