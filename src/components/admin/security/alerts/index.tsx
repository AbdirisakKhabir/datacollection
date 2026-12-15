"use client";

import { useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiError, api, toQuery } from "@/lib/api-client";
import type { SecurityTabProps } from "../sessions-tab";
import TabNav from "../tab-nav";
import AlertDetail from "./alert-detail";
import FilterChips from "@/components/common/filter-chips";
import { SEVERITY_COLOR, STATUS_COLOR, type AlertRow } from "./types";

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
const STATUSES = ["OPEN", "INVESTIGATING", "RESOLVED", "FALSE_ALARM"] as const;

/** Security Center › Alerts (Phase 7 §8.2): filters, list, details with notes and status. */
export default function AlertsTab({ canUpdate }: SecurityTabProps) {
  const t = useTranslations("security.center");
  const ts = useTranslations("security");
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const [severity, setSeverity] = useState(params.get("severity") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [busy, setBusy] = useState(false);
  const query = toQuery({ severity, status, page, perPage: 25 });
  const { data } = useQuery({
    queryKey: ["security-alerts", query],
    queryFn: () => api<{ data: AlertRow[]; meta: { page: number; lastPage: number; total: number } }>(`/api/security/alerts${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const rows = data?.data ?? [];
  const open = rows.find((r) => r.id === openId) ?? null;

  const update = async (input: { status?: AlertRow["status"]; note?: string }) => {
    if (!open) return false;
    setBusy(true);
    try {
      await api(`/api/security/alerts/${open.id}`, { method: "PATCH", body: input });
      await queryClient.invalidateQueries({ queryKey: ["security-alerts"] });
      toast.success(t("alerts.saved"));
      return true;
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("alerts.failed"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <TabNav active="alerts" />
      <ComponentCard title={t("alerts.title")} desc={t("alerts.desc")}>
        <div className="mb-4 flex flex-col gap-3">
          <FilterChips label={t("alerts.severity")} value={severity} onChange={(v) => (setSeverity(v), setPage(1))} options={[{ value: "", label: t("alerts.all") }, ...SEVERITIES.map((s) => ({ value: s, label: ts(`severity.${s}`) }))]} />
          <FilterChips label={t("alerts.status")} value={status} onChange={(v) => (setStatus(v), setPage(1))} options={[{ value: "", label: t("alerts.all") }, ...STATUSES.map((s) => ({ value: s, label: ts(`alerts.statuses.${s}`) }))]} />
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("alerts.empty")}</p>
        ) : (
          <div className="relative overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {["time", "severity", "alert", "status"].map((c) => (
                    <th key={c} className="px-3 py-2.5 text-start font-medium">{t(`alerts.cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {rows.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-gray-50 dark:hover:bg-white/3" onClick={() => setOpenId(r.id)}>
                    <td className="px-3 py-2.5 whitespace-nowrap text-gray-600 dark:text-gray-400"><DateTime value={r.createdAt} /></td>
                    <td className="px-3 py-2.5"><Badge size="sm" color={SEVERITY_COLOR[r.severity]}>{ts(`severity.${r.severity}`)}</Badge></td>
                    <td className="px-3 py-2.5">
                      <button type="button" className="text-start font-medium text-gray-800 hover:text-brand-500 dark:text-white/90" onClick={() => setOpenId(r.id)}>{r.title}</button>
                      <p className="font-mono text-xs text-gray-500 dark:text-gray-400">{r.code}</p>
                    </td>
                    <td className="px-3 py-2.5"><Badge size="sm" color={STATUS_COLOR[r.status]}>{ts(`alerts.statuses.${r.status}`)}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.meta.lastPage > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>{t("alerts.previous")}</Button>
            <span className="text-gray-500 dark:text-gray-400">{t("alerts.pageOf", { page, total: data.meta.lastPage })}</span>
            <Button size="sm" variant="outline" disabled={page >= data.meta.lastPage} onClick={() => setPage((p) => p + 1)}>{t("alerts.next")}</Button>
          </div>
        )}
      </ComponentCard>
      <AlertDetail key={open?.id ?? "none"} alert={open} canUpdate={canUpdate} busy={busy} onClose={() => setOpenId(null)} onUpdate={update} />
    </>
  );
}
