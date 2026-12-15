"use client";

import { RelativeTime } from "@/components/common/date-time";
import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import OptionSelect from "@/components/common/option-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { cn } from "@/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import FieldNav from "../common/field-nav";

interface DeviceRow {
  id: string;
  name: string;
  appVersion: string | null;
  status: "ACTIVE" | "SIGN_OUT_PENDING" | "SIGNED_OUT" | "BLOCKED";
  waitingCount: number;
  lastSeenAt: string;
  lastSyncAt: string | null;
  user: { id: string; name: string };
}

interface IssueRow {
  id: string;
  agent: { id: string; name: string };
  reason: string;
  reasonText: string;
  status: string;
  assignmentId: string | null;
  startedAt: string | null;
  outcome: string | null;
  createdAt: string;
}

const STATUS = { ACTIVE: "success", SIGN_OUT_PENDING: "warning", SIGNED_OUT: "gray", BLOCKED: "error" } as const;

/** Phones and their actions, plus refused uploads (spec §12.6). */
export default function DevicesPage({ currentVersion, assignments }: { currentVersion: string; assignments: { id: string; label: string }[] }) {
  const t = useTranslations("fieldWork.devices");
  const tw = useTranslations("fieldWork");
  const can = useCan();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"devices" | "issues">("devices");
  const [into, setInto] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const devices = useQuery({ queryKey: ["field-devices"], queryFn: () => api<{ data: DeviceRow[] }>("/api/field-devices").then((r) => r.data) });
  const issues = useQuery({ queryKey: ["field-issues"], queryFn: () => api<{ data: IssueRow[] }>("/api/field-upload-issues").then((r) => r.data) });
  const canUpdate = can("field_assignments.update");

  const act = async (url: string, body: unknown, ok: string) => {
    try {
      await api(url, { method: "POST", body });
      toast.success(ok);
      void qc.invalidateQueries({ queryKey: ["field-devices"] });
      void qc.invalidateQueries({ queryKey: ["field-issues"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };
  const older = (v: string | null) => !v || v.localeCompare(currentVersion, undefined, { numeric: true }) < 0;
  const open = (issues.data ?? []).filter((i) => i.status === "OPEN");

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} items={[{ label: tw("title"), href: "/field-assignments" }]} />
      <FieldNav />
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <nav className="flex gap-1 border-b border-gray-100 px-4 sm:px-6 dark:border-gray-800" role="tablist">
          {(["devices", "issues"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn("-mb-px border-b-2 px-3 py-3 text-sm font-medium", tab === k ? "border-brand-500 text-brand-500" : "border-transparent text-gray-500")}>
              {t(`tabs.${k}`)} {k === "issues" && open.length > 0 && <span className="ms-1 rounded-full bg-red-500 px-1.5 text-xs text-white">{open.length}</span>}
            </button>
          ))}
        </nav>
        {tab === "devices" ? (
          <div className="relative overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {["agent", "device", "version", "lastSeen", "lastSync", "waiting", "status", "actions"].map((h) => (
                    <th key={h} className="px-4 py-3 text-start font-medium first:ps-6 last:pe-6">{t(`cols.${h}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {(devices.data ?? []).map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 ps-6 font-medium text-gray-800 dark:text-white/90">{d.user.name}</td>
                    <td className="px-4 py-2.5">{d.name}</td>
                    <td className={cn("px-4 py-2.5", older(d.appVersion) && "font-medium text-red-600")}>{d.appVersion ?? "—"}</td>
                    <td className="px-4 py-2.5"><RelativeTime value={d.lastSeenAt} /></td>
                    <td className="px-4 py-2.5"><RelativeTime value={d.lastSyncAt} /></td>
                    <td className="px-4 py-2.5">{d.waitingCount}</td>
                    <td className="px-4 py-2.5"><Badge size="sm" color={STATUS[d.status]}>{t(`statuses.${d.status}`)}</Badge></td>
                    <td className="px-4 py-2.5 pe-6">
                      {canUpdate && (
                        <div className="flex flex-wrap gap-1.5">
                          {d.status === "ACTIVE" && <Button size="xs" variant="outline" onClick={() => act(`/api/field-devices/${d.id}/sign-out`, {}, t("toasts.signOut"))}>{t("signOut")}</Button>}
                          {d.status !== "BLOCKED" && d.status !== "SIGNED_OUT" && (
                            <Button size="xs" variant="destructive" onClick={() => window.confirm(t("blockConfirm", { name: d.name })) && act(`/api/field-devices/${d.id}/block`, { reason: t("lostPhone") }, t("toasts.blocked"))}>{t("block")}</Button>
                          )}
                          {(d.status === "BLOCKED" || d.status === "SIGN_OUT_PENDING") && <Button size="xs" variant="outline" onClick={() => act(`/api/field-devices/${d.id}/unblock`, {}, t("toasts.unblocked"))}>{t("unblock")}</Button>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!(devices.data ?? []).length && <p className="px-6 py-12 text-center text-sm text-gray-500">{t("empty")}</p>}
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {(issues.data ?? []).length === 0 && <p className="px-6 py-12 text-center text-sm text-gray-500">{t("noIssues")}</p>}
            {(issues.data ?? []).map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-3 px-6 py-4 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-800 dark:text-white/90">{i.agent.name} · {i.reason}</p>
                  <p className="text-gray-600 dark:text-gray-400">{i.reasonText}</p>
                  <p className="text-xs text-gray-500"><RelativeTime value={i.createdAt} />{i.outcome ? ` · ${i.outcome}` : ""}</p>
                </div>
                {i.status === "OPEN" && canUpdate ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <OptionSelect size="sm" className="w-56" value={into[i.id] ?? i.assignmentId ?? ""} onChange={(v) => setInto({ ...into, [i.id]: v })} options={assignments.map((a) => ({ value: a.id, label: a.label }))} placeholder={t("chooseAssignment")} ariaLabel={t("chooseAssignment")} />
                    <Button size="sm" onClick={() => act(`/api/field-upload-issues/${i.id}/accept`, { assignmentId: into[i.id] ?? i.assignmentId ?? undefined }, t("toasts.accepted"))}>{t("accept")}</Button>
                    <Input className="h-9 w-40" placeholder={t("reason")} aria-label={t("reason")} value={reason[i.id] ?? ""} onChange={(e) => setReason({ ...reason, [i.id]: e.target.value })} />
                    <Button size="sm" variant="outline" onClick={() => act(`/api/field-upload-issues/${i.id}/dismiss`, { reason: reason[i.id] ?? "" }, t("toasts.dismissed"))}>{t("dismiss")}</Button>
                  </div>
                ) : (
                  <Badge size="sm" color={i.status === "ACCEPTED" ? "success" : i.status === "DISMISSED" ? "gray" : "warning"}>{t(`issueStatuses.${i.status}`)}</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </ComponentCard>
    </>
  );
}
