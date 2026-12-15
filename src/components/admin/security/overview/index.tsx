"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import { DateTime, RelativeTime } from "@/components/common/date-time";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import type { overview } from "@/server/security/center";
import TabNav from "../tab-nav";
import RoutineCard from "./routine-card";
import StatTile from "./stat-tile";

type Overview = Awaited<ReturnType<typeof overview>>;

interface SecurityOverviewProps {
  initial: Overview;
  canUpdate: boolean;
}

/** Security Center › Overview (Phase 7 §12.1). */
export default function SecurityOverview({ initial, canUpdate }: SecurityOverviewProps) {
  const t = useTranslations("security.center");
  const { data = initial } = useQuery({ queryKey: ["security-overview"], queryFn: () => api<{ data: Overview }>("/api/security/overview").then((r) => r.data), initialData: initial, refetchInterval: 60_000 });
  const failing = data.score.checks.filter((c) => !c.ok && !c.key.startsWith("routine."));
  const switchesOn = data.emergency.filter((e) => e.isOn);
  const pct = Math.round((data.score.ok / Math.max(1, data.score.total)) * 100);

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <TabNav active="overview" />
      {switchesOn.length > 0 && (
        <div role="status" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          {t("overview.emergencyOn", { switches: switchesOn.map((s) => t(`overview.switchNames.${s.key}` as "overview.switchNames.read_only")).join(", ") })}{" "}
          <Link href="/admin/security/emergency" className="font-medium underline">{t("overview.manage")}</Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile label={t("overview.critical")} value={data.alerts.CRITICAL} tone={data.alerts.CRITICAL ? "bad" : "good"} href="/admin/security/alerts?severity=CRITICAL" />
        <StatTile label={t("overview.high")} value={data.alerts.HIGH} tone={data.alerts.HIGH ? "bad" : "good"} href="/admin/security/alerts?severity=HIGH" />
        <StatTile label={t("overview.medium")} value={data.alerts.MEDIUM} tone={data.alerts.MEDIUM ? "warn" : "good"} href="/admin/security/alerts?severity=MEDIUM" />
        <StatTile label={t("overview.low")} value={data.alerts.LOW} href="/admin/security/alerts?severity=LOW" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("overview.scoreTitle")} desc={t("overview.scoreDesc", { ok: data.score.ok, total: data.score.total })}>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("overview.scoreTitle")}>
            <div className={pct >= 80 ? "h-full bg-green-500" : pct >= 50 ? "h-full bg-amber-500" : "h-full bg-red-500"} style={{ width: `${pct}%` }} />
          </div>
          {failing.length ? (
            <ul className="mt-4 space-y-2 text-sm">
              {failing.map((c) => (
                <li key={c.key} className="flex gap-2 text-gray-700 dark:text-gray-300">
                  <span aria-hidden className="text-red-500">✕</span>
                  {t(`overview.checks.${c.key}` as "overview.checks.contacts")}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-green-600 dark:text-green-500">{t("overview.allGood")}</p>
          )}
        </ComponentCard>

        <ComponentCard title={t("overview.health")}>
          <dl className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
            <Row label={t("overview.activeSessions")}>{data.activeSessions}</Row>
            <Row label={t("overview.chain")}>
              {data.lastChainCheck ? (
                <span className="inline-flex items-center gap-2">
                  <Badge size="sm" color={data.lastChainCheck.ok ? "success" : "error"}>{data.lastChainCheck.ok ? t("overview.chainOk", { rows: data.lastChainCheck.checked.toLocaleString() }) : t("overview.chainBroken", { seq: data.lastChainCheck.firstBrokenSeq ?? 0 })}</Badge>
                  <RelativeTime value={data.lastChainCheck.checkedAt} />
                </span>
              ) : (
                t("overview.never")
              )}
            </Row>
            <Row label={t("overview.keyRotation")}>
              {t("overview.currentKey", { key: data.currentKey })} · {data.lastKeyRotation ? <DateTime value={data.lastKeyRotation} /> : t("overview.never")}
            </Row>
            <Row label={t("overview.scan")}>{data.lastScan ? <DateTime value={data.lastScan} /> : t("overview.never")}</Row>
            <Row label={t("overview.accessReview")}>
              {data.accessReview ? (
                data.accessReview.completedAt ? (
                  <>{t("overview.reviewDone")} <DateTime value={data.accessReview.completedAt} /></>
                ) : (
                  <Link href="/admin/security/access" className="text-brand-500 hover:text-brand-600 dark:text-brand-400">{t("overview.reviewOpen", { count: data.accessReview.open })}</Link>
                )
              ) : (
                t("overview.never")
              )}
            </Row>
          </dl>
        </ComponentCard>

        <ComponentCard title={t("overview.unusedTitle")} desc={t("overview.unusedDesc")}>
          {data.unused.list.length ? (
            <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
              {data.unused.list.map((u) => (
                <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2.5 first:pt-0">
                  <Link href={`/admin/users/${u.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{u.name}</Link>
                  <span className="text-gray-500 dark:text-gray-400">
                    {u.neverUsed ? t("overview.neverUsed") : <>{t("overview.lastUsed")} <DateTime value={u.lastUsed} /></>} · {t("overview.deactivateOn")} <DateTime value={u.deactivateOn} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">{t("overview.noUnused")}</p>
          )}
        </ComponentCard>

        <RoutineCard canUpdate={canUpdate} />
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-end font-medium text-gray-800 dark:text-white/90">{children}</dd>
    </div>
  );
}
