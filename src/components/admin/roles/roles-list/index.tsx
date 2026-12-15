"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import RoleDialog, { type RoleDialogMode } from "../role-dialog";
import type { RoleSummary } from "../types";
import RoleCard from "./role-card";

interface RolesListProps {
  initial: RoleSummary[];
  /** Controlled from the page header's "New role" button. */
  createOpen: boolean;
  onCreateOpenChange: (open: boolean) => void;
}

export default function RolesList({ initial, createOpen, onCreateOpenChange }: RolesListProps) {
  const t = useTranslations("roles");
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<RoleDialogMode | null>(null);
  const [toDelete, setToDelete] = useState<RoleSummary | null>(null);

  const { data: roles = initial } = useQuery({
    queryKey: ["roles"],
    queryFn: async () => (await api<{ data: RoleSummary[] }>("/api/roles")).data,
    initialData: initial,
  });

  const deleteMutation = useMutation({
    mutationFn: (role: RoleSummary) => api(`/api/roles/${role.id}`, { method: "DELETE" }),
    onSuccess: (_d, role) => {
      toast.success(t("toasts.deleted", { name: role.name }));
      setToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["roles"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const activeDialog: RoleDialogMode | null = createOpen ? { kind: "create" } : dialog;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.map((role) => (
          <RoleCard
            key={role.id}
            role={role}
            onRename={() => setDialog({ kind: "rename", role })}
            onDuplicate={() => setDialog({ kind: "create", copyFrom: { id: role.id, name: role.name } })}
            onDelete={() => setToDelete(role)}
          />
        ))}
      </div>

      <RoleDialog
        mode={activeDialog}
        roles={roles}
        onClose={() => {
          setDialog(null);
          onCreateOpenChange(false);
        }}
        onSaved={(role, kind) => {
          setDialog(null);
          onCreateOpenChange(false);
          queryClient.invalidateQueries({ queryKey: ["roles"] });
          if (kind === "create") {
            toast.success(t("toasts.created", { name: role.name }));
            router.push(`/admin/roles/${role.id}`);
          } else {
            toast.success(t("toasts.renamed"));
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("deleteTitle", { name: toDelete?.name ?? "" })}
        description={t("deleteBody")}
        confirmLabel={t("actions.delete")}
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </>
  );
}
