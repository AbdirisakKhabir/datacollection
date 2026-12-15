"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ExportButton from "@/components/common/export-button";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import FilterChips from "@/components/common/filter-chips";

type View = "user" | "permission" | "changes";
interface UserRow { id: string; name: string; email: string; status: string; role: string; regions: string[]; permissions: string[]; lastLoginAt: string | null; accessChangedAt: string | null }
interface PermRow { permission: string; users: { id: string; name: string; role: string }[] }
interface ChangeRow { createdAt: string; userName: string; module: string; action: string; subjectLabel: string | null; description: string }

/** "Who can do what" (Phase 7 §4.3): by user, by sensitive permission, and recent changes. Excel needs step-up. */
export default function AccessReport() {
  const t = useTranslations("security.center.access");
  const [view, setView] = useState<View>("permission");
  const { data } = useQuery({ queryKey: ["access-report", view], queryFn: () => api<{ data: { view: View; rows: unknown[] } }>(`/api/security/access-report?view=${view}`).then((r) => r.data) });
  const rows = data?.view === view ? data.rows : [];
  return (
    <ComponentCard title={t("reportTitle")} desc={t("reportDesc")} action={<ExportButton url={`/api/security/access-report?view=${view}&format=xlsx`} size="sm">{t("excel")}</ExportButton>}>
      <div className="mb-4">
        <FilterChips label={t("view")} value={view} onChange={(v) => setView(v as View)} options={(["permission", "user", "changes"] as const).map((v) => ({ value: v, label: t(`views.${v}`) }))} />
      </div>
      <div className="relative max-h-[32rem] overflow-auto custom-scrollbar">
        {view === "permission" && (
          <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
            {(rows as PermRow[]).map((r) => (
              <li key={r.permission} className="py-3 first:pt-0">
                <p className="font-mono text-xs font-medium text-gray-800 dark:text-white/90">{r.permission} <span className="font-sans text-gray-500 dark:text-gray-400">· {t("userCount", { count: r.users.length })}</span></p>
                <p className="mt-1 text-gray-600 dark:text-gray-400">{r.users.map((u) => `${u.name} (${u.role})`).join(", ") || "—"}</p>
              </li>
            ))}
          </ul>
        )}
        {view === "user" && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                {["user", "role", "regions", "permissions", "accessChanged"].map((c) => <th key={c} className="px-3 py-2.5 text-start font-medium">{t(`cols.${c}`)}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {(rows as UserRow[]).map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2.5"><Link href={`/admin/users/${r.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{r.name}</Link></td>
                  <td className="px-3 py-2.5">{r.role}</td>
                  <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">{r.regions.join(", ") === "ALL" ? t("allRegions") : r.regions.join(", ")}</td>
                  <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">{t("permissionCount", { count: r.permissions.length })}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-gray-600 dark:text-gray-400">{r.accessChangedAt ? <DateTime value={r.accessChangedAt} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {view === "changes" && (
          <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
            {(rows as ChangeRow[]).map((r, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2.5 first:pt-0">
                <span className="text-gray-800 dark:text-white/90">{r.description}</span>
                <span className="text-xs text-gray-500 dark:text-gray-400">{r.userName} · <DateTime value={r.createdAt} /></span>
              </li>
            ))}
            {!rows.length && <li className="py-2 text-gray-500 dark:text-gray-400">{t("noChanges")}</li>}
          </ul>
        )}
      </div>
    </ComponentCard>
  );
}
