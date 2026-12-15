"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { PlusIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { cn } from "@/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import ScheduleDialog from "../schedule-dialog";
import type { ReportRow, RunRow, ScheduleRow, UserOption } from "../types";
import { downloadRunFile, useGenerate } from "../use-generate";
import HistoryTab from "./history-tab";
import SavedTab from "./saved-tab";
import SchedulesTab from "./schedules-tab";

interface ReportsLibraryProps {
  me: string;
  isAdmin: boolean;
  users: UserOption[];
  emailConfigured: boolean;
}

const TABS = ["saved", "history", "schedules"] as const;

/** Reports library (spec §9.5): saved reports, report history, schedules. */
export default function ReportsLibrary({ me, isAdmin, users, emailConfigured }: ReportsLibraryProps) {
  const t = useTranslations("reports.ui");
  const toast = useToast();
  const can = useCan();
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as (typeof TABS)[number]) : "saved";
  const canExport = can("reports.export");
  const { generate, busy } = useGenerate();
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<{ reportId: string } | ScheduleRow | null>(null);
  const [toDelete, setToDelete] = useState<{ kind: "report" | "schedule"; id: string; title: string } | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const reports = useQuery({ queryKey: ["reports"], queryFn: () => api<{ data: ReportRow[] }>("/api/reports").then((r) => r.data) });
  const runs = useQuery({ queryKey: ["report-runs"], queryFn: () => api<{ data: RunRow[] }>("/api/report-runs").then((r) => r.data), refetchInterval: tab === "history" ? 5000 : false });
  const schedules = useQuery({ queryKey: ["report-schedules"], queryFn: () => api<{ data: ScheduleRow[] }>("/api/report-schedules").then((r) => r.data) });
  const refresh = () => ["reports", "report-runs", "report-schedules"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const failedMine = (schedules.data ?? []).filter((s) => s.ownerId === me && s.runs[0]?.status === "FAILED").length;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        description={t("subtitle")}
        actions={
          canExport && (
            <Link href="/reports/new" className={buttonVariants()}>
              <PlusIcon className="size-5" />
              {t("new")}
            </Link>
          )
        }
      />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <nav className="flex gap-1 border-b border-gray-100 px-4 sm:px-6 dark:border-gray-800" role="tablist">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => router.replace(k === "saved" ? pathname : `${pathname}?tab=${k}`, { scroll: false })}
              className={cn("-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap", tab === k ? "border-brand-500 text-brand-500 dark:text-brand-400" : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white/90")}
            >
              {t(`tabs.${k}`)}
              {k === "schedules" && failedMine > 0 && <span className="rounded-full bg-red-500 px-1.5 text-xs text-white" aria-label={t("failedBadge", { count: failedMine })}>{failedMine}</span>}
            </button>
          ))}
        </nav>
        {tab === "saved" && (
          <SavedTab
            rows={reports.data ?? []}
            me={me}
            isAdmin={isAdmin}
            canExport={canExport}
            busy={busy && busyRow ? { id: busyRow, format: busy } : null}
            onDownload={async (r, f) => {
              setBusyRow(r.id);
              await generate(r.id, f);
              setBusyRow(null);
              refresh();
            }}
            onDuplicate={(r) => act(() => api(`/api/reports/${r.id}/duplicate`, { method: "POST" }), t("duplicated", { title: r.title }))}
            onSchedule={(r) => setSchedule({ reportId: r.id })}
            onDelete={(r) => setToDelete({ kind: "report", id: r.id, title: r.title })}
          />
        )}
        {tab === "history" && <HistoryTab rows={runs.data ?? []} canExport={canExport} emailConfigured={emailConfigured} onDownload={(r) => downloadRunFile(r.id).catch((e) => toast.error(String(e.message ?? e)))} />}
        {tab === "schedules" && (
          <SchedulesTab
            rows={schedules.data ?? []}
            me={me}
            isAdmin={isAdmin}
            canExport={canExport}
            running={running}
            onEdit={setSchedule}
            onToggle={(s) =>
              act(
                () =>
                  api(`/api/report-schedules/${s.id}`, {
                    method: "PATCH",
                    // Only the schedule's own fields: request bodies refuse unknown fields.
                    body: {
                      reportId: s.reportId,
                      frequency: s.frequency,
                      dayOfWeek: s.dayOfWeek,
                      dayOfMonth: s.dayOfMonth,
                      timeOfDay: s.timeOfDay,
                      formats: s.formats,
                      recipientUserIds: s.recipientUserIds,
                      externalEmails: s.externalEmails ?? [],
                      stopWhenClosed: s.stopWhenClosed,
                      endsAt: s.endsAt,
                      isActive: !s.isActive,
                    },
                  }),
                s.isActive ? t("pausedToast") : t("resumedToast"),
              )
            }
            onRunNow={async (s) => {
              setRunning(s.id);
              await act(() => api(`/api/report-schedules/${s.id}/run-now`, { method: "POST" }), t("ranNow"));
              setRunning(null);
            }}
            onDelete={(s) => setToDelete({ kind: "schedule", id: s.id, title: s.report.title })}
          />
        )}
      </ComponentCard>
      <ScheduleDialog
        target={schedule}
        users={users}
        canEmailExternal={isAdmin}
        onClose={() => setSchedule(null)}
        onSaved={() => {
          setSchedule(null);
          refresh();
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t(toDelete?.kind === "schedule" ? "deleteScheduleTitle" : "deleteTitle", { title: toDelete?.title ?? "" })}
        description={t(toDelete?.kind === "schedule" ? "deleteScheduleBody" : "deleteBody")}
        confirmLabel={t("delete")}
        destructive
        onConfirm={() => {
          const d = toDelete!;
          setToDelete(null);
          void act(() => api(d.kind === "report" ? `/api/reports/${d.id}` : `/api/report-schedules/${d.id}`, { method: "DELETE" }), t("deleted"));
        }}
      />
    </>
  );
}
