"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";
import type { SecurityTabProps } from "../sessions-tab";
import TabNav from "../tab-nav";
import ReasonDialog from "./reason-dialog";

interface SwitchState {
  key: "read_only" | "pause_public" | "stop_field_sync" | "disable_exports";
  isOn: boolean;
  reason: string | null;
  changedAt: string | null;
  changedBy: string | null;
}
const ACTIONS = ["sign_out_all", "force_password_change", "block_all_devices"] as const;
type Pending = { kind: "switch"; key: SwitchState["key"]; on: boolean } | { kind: "action"; key: (typeof ACTIONS)[number] } | null;

/** Security Center › Emergency (Phase 7 §10.1): switches to contain an incident quickly. */
export default function EmergencyTab({ canUpdate, superAdmin }: SecurityTabProps) {
  const t = useTranslations("security.center");
  const te = useTranslations("security.emergency");
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["emergency"], queryFn: () => api<{ data: SwitchState[] }>("/api/security/emergency").then((r) => r.data) });
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      const body = pending.kind === "switch" ? { switch: pending.key, on: pending.on, reason } : { action: pending.key, reason };
      const res = await api<{ data: { affected?: number } }>("/api/security/emergency", { method: "PUT", body });
      toast.success(pending.kind === "action" ? t("emergency.actionDone", { count: res.data.affected ?? 0 }) : t("emergency.saved"));
      setPending(null);
      await queryClient.invalidateQueries({ queryKey: ["emergency"] });
      router.refresh(); // the banner on every page
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("emergency.failed"));
    } finally {
      setBusy(false);
    }
  };

  const title = pending ? (pending.kind === "switch" ? te(`switches.${pending.key}.title`) : te(`actions.${pending.key}.title`)) : "";
  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <TabNav active="emergency" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("emergency.switchesTitle")} desc={t("emergency.switchesDesc")}>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {data.map((s) => (
              <li key={s.key} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
                    {te(`switches.${s.key}.title`)}
                    <Badge size="sm" color={s.isOn ? "error" : "gray"}>{s.isOn ? t("emergency.on") : t("emergency.off")}</Badge>
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{te(`switches.${s.key}.help`)}</p>
                  {s.changedAt && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {t("emergency.lastChange", { by: s.changedBy ?? "—", reason: s.reason ?? "" })} · <DateTime value={s.changedAt} />
                    </p>
                  )}
                </div>
                {canUpdate && (
                  <Button size="sm" variant={s.isOn ? "outline" : "destructive"} onClick={() => setPending({ kind: "switch", key: s.key, on: !s.isOn })}>
                    {s.isOn ? t("emergency.turnOff") : t("emergency.turnOn")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </ComponentCard>
        <ComponentCard title={t("emergency.actionsTitle")} desc={t("emergency.actionsDesc")}>
          <ul className="divide-y divide-gray-100 dark:divide-gray-800">
            {ACTIONS.map((a) => (
              <li key={a} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-800 dark:text-white/90">{te(`actions.${a}.title`)}</p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{te(`actions.${a}.help`)}</p>
                  {a !== "block_all_devices" && !superAdmin && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("emergency.superAdminOnly")}</p>}
                </div>
                {canUpdate && (
                  <Button size="sm" variant="destructive" disabled={a !== "block_all_devices" && !superAdmin} onClick={() => setPending({ kind: "action", key: a })}>
                    {t("emergency.run")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </ComponentCard>
      </div>
      <ReasonDialog
        key={pending ? `${pending.kind}${pending.key}` : "none"}
        open={Boolean(pending)}
        title={title}
        description={pending?.kind === "switch" ? (pending.on ? t("emergency.confirmOn") : t("emergency.confirmOff")) : t("emergency.confirmAction")}
        confirmLabel={pending?.kind === "switch" ? (pending.on ? t("emergency.turnOn") : t("emergency.turnOff")) : t("emergency.run")}
        danger={pending?.kind === "action" || Boolean(pending?.kind === "switch" && pending.on)}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </>
  );
}
