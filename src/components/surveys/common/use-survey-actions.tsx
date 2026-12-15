"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { SurveyStatus } from "./types";

export type SurveyAction =
  | "pause"
  | "resume"
  | "close"
  | "reopen"
  | "unschedule"
  | "archive"
  | "restore"
  | "delete"
  | "duplicate";

export interface ActionTarget {
  id: string;
  code: string;
  title: string;
  status: SurveyStatus;
  wasEverPublished: boolean;
}

/** These ask for confirmation first. */
const CONFIRM: Partial<Record<SurveyAction, "close" | "archive" | "delete" | "unschedule" | "pause">> = {
  close: "close",
  archive: "archive",
  delete: "delete",
  unschedule: "unschedule",
  pause: "pause",
};

/**
 * Status changes, duplicate and delete for a survey, with confirmations and
 * toasts. The server re-checks every rule.
 */
export function useSurveyActions(options: { onDone?: (action: SurveyAction, data?: unknown) => void } = {}) {
  const t = useTranslations("surveys");
  const toast = useToast();
  const can = useCan();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<{ action: SurveyAction; target: ActionTarget } | null>(null);

  const mutation = useMutation({
    mutationFn: async ({ action, target }: { action: SurveyAction; target: ActionTarget }) => {
      if (action === "delete") return api(`/api/surveys/${target.id}`, { method: "DELETE" });
      return api<{ data: { id: string; code: string } }>(`/api/surveys/${target.id}/${action}`, { method: "POST" });
    },
    onSuccess: (data, { action, target }) => {
      setPending(null);
      queryClient.invalidateQueries({ queryKey: ["surveys"] });
      if (action === "duplicate") {
        const copy = (data as { data: { id: string; code: string } }).data;
        toast.success(t("toasts.duplicated", { code: copy.code }));
        router.push(`/surveys/${copy.id}/builder`);
      } else if (action === "delete") {
        toast.success(t("toasts.deleted"));
      } else {
        toast.success(t(`toasts.${action}`, { code: target.code }));
      }
      options.onDone?.(action, data);
      router.refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const allowed = (s: ActionTarget): SurveyAction[] => {
    const list: SurveyAction[] = [];
    const publish = can("surveys.publish");
    if (publish && s.status === "LIVE") list.push("pause");
    if (publish && s.status === "PAUSED") list.push("resume");
    if (publish && (s.status === "LIVE" || s.status === "PAUSED")) list.push("close");
    if (publish && s.status === "CLOSED") list.push("reopen");
    if (publish && s.status === "SCHEDULED") list.push("unschedule");
    if (can("surveys.create")) list.push("duplicate");
    if (can("surveys.delete") && s.status !== "ARCHIVED") list.push("archive");
    if (can("surveys.delete") && s.status === "ARCHIVED") list.push("restore");
    if (can("surveys.delete") && !s.wasEverPublished) list.push("delete");
    return list;
  };

  const run = (action: SurveyAction, target: ActionTarget) => {
    if (CONFIRM[action]) setPending({ action, target });
    else mutation.mutate({ action, target });
  };

  const kind = pending ? CONFIRM[pending.action] : undefined;
  const dialogs = (
    <ConfirmDialog
      open={Boolean(pending)}
      onOpenChange={(open) => !open && setPending(null)}
      title={kind ? t(`confirm.${kind}Title`, { title: pending!.target.title }) : ""}
      description={kind ? t(`confirm.${kind}Body`) : undefined}
      confirmLabel={pending ? t(`actions.${pending.action}`) : ""}
      destructive={pending?.action === "delete" || pending?.action === "archive"}
      pending={mutation.isPending}
      onConfirm={() => pending && mutation.mutate(pending)}
    />
  );

  return { allowed, run, dialogs, busy: mutation.isPending };
}
