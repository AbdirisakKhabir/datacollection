"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";

interface Approval {
  id: string;
  requestedById: string;
  requestedBy: string | null;
  scope: { kind?: string; surveyId?: string | null; role?: string; user?: string };
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "USED";
  decidedBy: string | null;
  createdAt: string;
  expiresAt: string;
}
const COLOR = { PENDING: "warning", APPROVED: "success", REJECTED: "error", USED: "gray" } as const;

/** Export approvals and role-change requests (Phase 7 §9.2, §4.4). Nobody decides their own request. */
export default function Approvals({ canUpdate, meId }: { canUpdate: boolean; meId: string }) {
  const t = useTranslations("security.center.access");
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["export-approvals"], queryFn: () => api<{ data: Approval[] }>("/api/security/export-approvals").then((r) => r.data) });
  const [busy, setBusy] = useState<string | null>(null);
  const decide = async (a: Approval, approve: boolean) => {
    setBusy(a.id);
    try {
      await api(`/api/security/export-approvals/${a.id}/decide`, { method: "POST", body: { approve } });
      toast.success(approve ? t("approved") : t("rejected"));
      await queryClient.invalidateQueries({ queryKey: ["export-approvals"] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(null);
    }
  };
  return (
    <ComponentCard title={t("approvalsTitle")} desc={t("approvalsDesc")}>
      {data.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("noApprovals")}</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
          {data.slice(0, 50).map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-800 dark:text-white/90">
                  {a.scope.kind === "role_change" ? t("roleRequest", { name: a.requestedBy ?? "—", user: a.scope.user ?? "", role: a.scope.role ?? "" }) : t("exportRequest", { name: a.requestedBy ?? "—", kind: a.scope.kind ?? "" })}
                </p>
                <p className="text-gray-600 dark:text-gray-400">{a.reason}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400"><DateTime value={a.createdAt} />{a.decidedBy ? ` · ${a.decidedBy}` : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge size="sm" color={COLOR[a.status]}>{t(`statuses.${a.status}`)}</Badge>
                {canUpdate && a.status === "PENDING" && a.requestedById !== meId && (
                  <>
                    <Button size="xs" disabled={busy === a.id} onClick={() => decide(a, true)}>{t("approve")}</Button>
                    <Button size="xs" variant="outline" disabled={busy === a.id} onClick={() => decide(a, false)}>{t("reject")}</Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ComponentCard>
  );
}
