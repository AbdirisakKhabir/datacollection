"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { LockIcon, InfoCircleIcon } from "@/icons";
import { ApiError, api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import {
  sameSet,
  toggleCell,
  toggleColumn,
  toggleRow,
  wouldClearRow,
} from "@/lib/permission-matrix";
import type { Action, Group } from "@/server/access";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { RoleDetails } from "../types";
import MatrixTable from "./matrix-table";
import RoleHeader from "./role-header";
import SaveBar from "./save-bar";
import { useLeaveWarning } from "./use-leave-warning";

type PendingClear = { kind: "row"; module: string; actions: Action[] } | { kind: "column" } | null;

export default function PermissionMatrix({ role: initialRole }: { role: RoleDetails }) {
  const t = useTranslations("roles");
  const ta = useTranslations("access");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const can = useCan();

  const [role, setRole] = useState(initialRole);
  const [saved, setSaved] = useState<Set<string>>(() => new Set(initialRole.permissions));
  const [current, setCurrent] = useState<Set<string>>(() => new Set(initialRole.permissions));
  const [collapsed, setCollapsed] = useState<Set<Group>>(new Set());
  const [pendingClear, setPendingClear] = useState<PendingClear>(null);
  const [saving, setSaving] = useState(false);

  const readOnly = role.isLocked || !can("roles.update");
  const dirty = useMemo(() => !sameSet(saved, current), [saved, current]);
  useLeaveWarning(dirty, t("matrix.leaveWarning"));

  const onCell = (module: string, action: Action, checked: boolean) => {
    // Unticking View clears the row: confirm first when other boxes are ticked.
    if (!checked && action === "view") {
      const others = wouldClearRow(current, module, action);
      if (others.length) {
        setPendingClear({ kind: "row", module, actions: others });
        return;
      }
    }
    setCurrent((prev) => toggleCell(prev, module, action, checked));
  };

  const onColumn = (action: Action, checked: boolean) => {
    if (!checked && action === "view" && [...current].some((p) => !p.endsWith(".view"))) {
      setPendingClear({ kind: "column" });
      return;
    }
    setCurrent((prev) => toggleColumn(prev, action, checked));
  };

  const confirmClear = () => {
    if (!pendingClear) return;
    setCurrent((prev) =>
      pendingClear.kind === "row"
        ? toggleCell(prev, pendingClear.module, "view", false)
        : toggleColumn(prev, "view", false),
    );
    setPendingClear(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await api<{ permissions: string[]; usersAffected: number }>(
        `/api/roles/${role.id}/permissions`,
        { method: "PUT", body: { permissions: [...current] } },
      );
      const next = new Set(res.permissions);
      setSaved(next);
      setCurrent(next);
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success(t("toasts.saved", { name: role.name, count: res.usersAffected }));
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("genericError"));
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = async ({ name, description }: { name: string; description: string }) => {
    try {
      const res = await api<{ data: RoleDetails }>(`/api/roles/${role.id}`, {
        method: "PATCH",
        body: { name, description },
      });
      setRole((r) => ({ ...r, name: res.data.name, description: res.data.description }));
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast.success(t("toasts.renamed"));
      return null;
    } catch (e) {
      if (e instanceof ApiError && e.errors.name) return e.errors.name[0];
      return e instanceof Error ? e.message : tc("genericError");
    }
  };

  const clearCopy =
    pendingClear?.kind === "row"
      ? {
          title: t("matrix.clearRowTitle", { module: ta(`modules.${pendingClear.module}.label`) }),
          body: t("matrix.clearRowBody", {
            actions: pendingClear.actions.map((a) => ta(`actions.${a}`)).join(", "),
          }),
        }
      : {
          title: t("matrix.clearRowTitle", { module: ta("actions.view") }),
          body: t("matrix.clearRowBody", { actions: tc("all") }),
        };

  return (
    <>
      <RoleHeader role={role} editable={!readOnly} onSave={saveDetails} />

      {role.isLocked ? (
        <Alert variant="warning" className="mb-4 px-4 py-3">
          <LockIcon />
          <AlertDescription>{t("matrix.lockedBanner")}</AlertDescription>
        </Alert>
      ) : (
        readOnly && (
          <Alert variant="info" className="mb-4 px-4 py-3">
            <InfoCircleIcon />
            <AlertDescription>{t("matrix.readOnly")}</AlertDescription>
          </Alert>
        )
      )}

      <MatrixTable
        value={current}
        readOnly={readOnly}
        collapsed={collapsed}
        onToggleGroup={(group) =>
          setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(group)) next.delete(group);
            else next.add(group);
            return next;
          })
        }
        onCell={onCell}
        onRow={(module, checked) => setCurrent((prev) => toggleRow(prev, module, checked))}
        onColumn={onColumn}
      />

      {dirty && !readOnly && (
        <SaveBar saving={saving} onDiscard={() => setCurrent(new Set(saved))} onSave={save} />
      )}

      <ConfirmDialog
        open={Boolean(pendingClear)}
        onOpenChange={(open) => !open && setPendingClear(null)}
        title={clearCopy.title}
        description={clearCopy.body}
        confirmLabel={t("matrix.clearRowConfirm")}
        destructive
        onConfirm={confirmClear}
      />
    </>
  );
}
