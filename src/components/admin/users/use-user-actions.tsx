"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useCan, useCurrentUser } from "@/lib/can";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import TempPasswordDialog from "./temp-password-dialog";
import type { UserRow } from "./types";

type Pending = { kind: "delete" | "deactivate" | "reset"; user: UserRow } | null;
type Target = Pick<UserRow, "id" | "name" | "status" | "role">;

/**
 * Row actions for a user (status, unlock, reset password, delete), with
 * their confirmation and temporary-password dialogs. Used by the list and
 * the details page.
 */
export function useUserActions(options: { onDeleted?: () => void; onChanged?: () => void } = {}) {
  const t = useTranslations("users");
  const toast = useToast();
  const queryClient = useQueryClient();
  const can = useCan();
  const me = useCurrentUser();
  const [pending, setPending] = useState<Pending>(null);
  const [tempPassword, setTempPassword] = useState<{ password: string; name: string } | null>(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    options.onChanged?.();
  };
  const onError = (e: Error) => toast.error(e.message);

  const statusMutation = useMutation({
    mutationFn: ({ user, status }: { user: Target; status: "ACTIVE" | "INACTIVE" }) =>
      api(`/api/users/${user.id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: (_d, { user, status }) => {
      toast.success(t(status === "ACTIVE" ? "toasts.activated" : "toasts.deactivated", { name: user.name }));
      setPending(null);
      refresh();
    },
    onError,
  });

  const unlockMutation = useMutation({
    mutationFn: (user: Target) => api(`/api/users/${user.id}/unlock`, { method: "POST" }),
    onSuccess: (_d, user) => {
      toast.success(t("toasts.unlocked", { name: user.name }));
      refresh();
    },
    onError,
  });

  const resetMutation = useMutation({
    mutationFn: (user: Target) =>
      api<{ temporaryPassword: string }>(`/api/users/${user.id}/reset-password`, { method: "POST" }),
    onSuccess: (data, user) => {
      setPending(null);
      setTempPassword({ password: data.temporaryPassword, name: user.name });
      toast.success(t("toasts.passwordReset", { name: user.name }));
      refresh();
    },
    onError,
  });

  const deleteMutation = useMutation({
    mutationFn: (user: Target) => api(`/api/users/${user.id}`, { method: "DELETE" }),
    onSuccess: (_d, user) => {
      toast.success(t("toasts.deleted", { name: user.name }));
      setPending(null);
      refresh();
      options.onDeleted?.();
    },
    onError,
  });

  /** Which actions the current user may take on `user` (the server re-checks). */
  const allowed = (user: Target) => {
    const manageable = !user.role.isLocked || me.role.isLocked;
    const self = user.id === me.id;
    const update = can("users.update") && manageable;
    return {
      edit: update,
      resetPassword: update,
      toggleStatus: update && !self && user.status !== "LOCKED",
      unlock: update && user.status === "LOCKED",
      delete: can("users.delete") && manageable && !self,
    };
  };

  const actions = {
    requestDelete: (user: UserRow) => setPending({ kind: "delete", user }),
    requestDeactivate: (user: UserRow) => setPending({ kind: "deactivate", user }),
    requestReset: (user: UserRow) => setPending({ kind: "reset", user }),
    activate: (user: Target) => statusMutation.mutate({ user, status: "ACTIVE" }),
    unlock: (user: Target) => unlockMutation.mutate(user),
  };

  const confirmPending = () => {
    if (!pending) return;
    if (pending.kind === "delete") deleteMutation.mutate(pending.user);
    if (pending.kind === "deactivate") statusMutation.mutate({ user: pending.user, status: "INACTIVE" });
    if (pending.kind === "reset") resetMutation.mutate(pending.user);
  };

  const name = pending?.user.name ?? "";
  const dialogCopy = {
    delete: { title: t("confirm.deleteTitle", { name }), body: t("confirm.deleteBody"), label: t("actions.delete") },
    deactivate: { title: t("confirm.deactivateTitle", { name }), body: t("confirm.deactivateBody"), label: t("actions.deactivate") },
    reset: { title: t("confirm.resetTitle", { name }), body: t("confirm.resetBody"), label: t("actions.resetPassword") },
  };
  const copy = pending ? dialogCopy[pending.kind] : dialogCopy.delete;

  const dialogs = (
    <>
      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => !open && setPending(null)}
        title={copy.title}
        description={copy.body}
        confirmLabel={copy.label}
        destructive={pending?.kind !== "reset"}
        pending={deleteMutation.isPending || statusMutation.isPending || resetMutation.isPending}
        onConfirm={confirmPending}
      />
      <TempPasswordDialog
        password={tempPassword?.password ?? null}
        userName={tempPassword?.name ?? ""}
        onClose={() => setTempPassword(null)}
      />
    </>
  );

  return { actions, allowed, dialogs };
}
