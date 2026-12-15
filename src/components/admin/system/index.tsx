"use client";

import { DateTime, RelativeTime } from "@/components/common/date-time";
import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import type { systemStatus } from "@/server/services/system-health";
import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

type Status = Awaited<ReturnType<typeof systemStatus>>;

const bytes = (n: number | null | undefined) => {
  if (n == null) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i ? 1 : 0)} ${units[i]}`;
};

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-end font-medium text-gray-800 dark:text-white/90">{children}</dd>
    </div>
  );
}

/** Administration › System: is everything working? (spec §8.3). Refreshes every 30 s. */
export default function SystemPage({ initial }: { initial: Status }) {
  const t = useTranslations("system");
  const format = useFormatter();
  const toast = useToast();
  const can = useCan();
  const [testing, setTesting] = useState(false);
  const { data = initial } = useQuery({ queryKey: ["system-status"], queryFn: () => api<{ data: Status }>("/api/system/status").then((r) => r.data), initialData: initial, refetchInterval: 30_000 });
  const uptime = (() => {
    const s = data.app.uptimeSeconds;
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    return d ? t("uptimeDays", { d, h }) : t("uptimeHours", { h, m });
  })();

  const testEmail = async () => {
    setTesting(true);
    try {
      await api("/api/settings/email/test", { method: "POST" });
      toast.success(t("emailSent"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("app")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("version")}>{data.app.version}</Row>
            <Row label={t("environment")}>
              <Badge size="sm" color={data.app.environment === "production" ? "success" : data.app.environment === "staging" ? "warning" : "gray"}>{data.app.environment}</Badge>
            </Row>
            <Row label={t("serverTime")}><DateTime value={data.app.serverTime} /></Row>
            <Row label={t("uptime")}>{uptime}</Row>
          </dl>
        </ComponentCard>
        <ComponentCard title={t("database")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("status")}>
              <Badge size="sm" color={data.database.ok ? "success" : "error"}>{t(data.database.ok ? "ok" : "down")}</Badge>
            </Row>
            <Row label={t("responseTime")}>{data.database.ms} ms</Row>
            <Row label={t("size")}>{bytes(data.database.sizeBytes)}</Row>
            <Row label={t("responses")}>{data.database.responses == null ? "—" : format.number(data.database.responses)}</Row>
          </dl>
        </ComponentCard>

        <ComponentCard title={t("jobs")} desc={t("jobsHelp")} className="xl:col-span-2" bodyClassName="p-0 sm:p-0">
          <div className="relative overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {["job", "lastRun", "result", "duration", "health"].map((c) => (
                    <th key={c} className="px-4 py-3 text-start font-medium first:ps-6 last:pe-6">{t(`cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {data.jobs.map((j) => (
                  <tr key={j.name} data-testid={`job-${j.name}`}>
                    <td className="px-4 py-3 ps-6">
                      <p className="font-medium text-gray-800 dark:text-white/90">{t(`jobNames.${j.name}`)}</p>
                      <p className="font-mono text-xs text-gray-400">{j.name}</p>
                    </td>
                    <td className="px-4 py-3"><RelativeTime value={j.lastStartedAt} /></td>
                    <td className="px-4 py-3">
                      {j.lastSuccess == null ? "—" : <Badge size="sm" color={j.lastSuccess ? "success" : "error"}>{t(j.lastSuccess ? "success" : "failed")}</Badge>}
                      {j.lastMessage && <p className="mt-1 max-w-sm truncate text-xs text-red-600" title={j.lastMessage}>{j.lastMessage}</p>}
                    </td>
                    <td className="px-4 py-3">{j.durationMs == null ? "—" : `${format.number(j.durationMs)} ms`}</td>
                    <td className="px-4 py-3 pe-6">
                      {j.neverRan ? (
                        <Badge size="sm" color="gray">{t("neverRan")}</Badge>
                      ) : j.failuresInRow >= 3 ? (
                        <Badge size="sm" color="error">{t("failingRow", { count: j.failuresInRow })}</Badge>
                      ) : j.late ? (
                        <Badge size="sm" color="error">{t("late")}</Badge>
                      ) : (
                        <Badge size="sm" color="success">{t("onTime")}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ComponentCard>

        <ComponentCard title={t("email")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("status")}>
              <Badge size="sm" color={data.email.configured ? "success" : "warning"}>{t(data.email.configured ? "configured" : "notConfigured")}</Badge>
            </Row>
            <Row label={t("lastSent")}><RelativeTime value={data.email.lastSentAt} /></Row>
            <Row label={t("lastError")}>{data.email.lastError ? <span className="text-red-600">{data.email.lastError}</span> : "—"}</Row>
          </dl>
          {can("settings.update") && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={testing || !data.email.configured} onClick={testEmail}>{t("sendTest")}</Button>
              <Link href="/admin/settings/email" className="self-center text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">{t("emailSettings")}</Link>
            </div>
          )}
        </ComponentCard>
        <ComponentCard title={t("storageQueues")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("reportFiles")}>{t("files", { count: data.storage.reportFiles, size: bytes(data.storage.reportBytes) })}</Row>
            <Row label={t("reportsWaiting")}>{data.queues.reportsWaiting}</Row>
            <Row label={t("uploadIssues")}><Link href="/field-assignments/devices?tab=issues" className="text-brand-500">{data.queues.openUploadIssues}</Link></Row>
            <Row label={t("flaggedWaiting")}><Link href="/data-quality" className="text-brand-500">{format.number(data.queues.flaggedWaiting)}</Link></Row>
          </dl>
        </ComponentCard>
        <ComponentCard title={t("backups")}>
          {data.backup ? (
            <dl className="divide-y divide-gray-100 dark:divide-gray-800">
              <Row label={t("lastBackup")}>{data.backup.date ? <DateTime value={data.backup.date} /> : "—"}</Row>
              <Row label={t("size")}>{bytes(data.backup.sizeBytes)}</Row>
              <Row label={t("result")}>
                <Badge size="sm" color={data.backup.result === "success" ? "success" : "error"}>{data.backup.result ?? "—"}</Badge>
              </Row>
            </dl>
          ) : (
            <p className="text-sm text-amber-700 dark:text-amber-400">{t("noBackup")}</p>
          )}
        </ComponentCard>
        <ComponentCard title={t("errors")}>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            <Row label={t("failedJobs24h")}>{data.errors.failedJobs24h}</Row>
            <Row label={t("errorTracker")}>
              {data.errors.trackerOn ? (data.errors.trackerUrl ? <a href={data.errors.trackerUrl} target="_blank" rel="noreferrer" className="text-brand-500">{t("openTracker")}</a> : t("trackerOn")) : <span className="text-gray-500">{t("trackerOff")}</span>}
            </Row>
          </dl>
        </ComponentCard>
      </div>
    </>
  );
}
