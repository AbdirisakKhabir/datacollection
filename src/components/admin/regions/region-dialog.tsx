"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { DialogTarget, RegionNode } from "./types";

interface RegionDialogProps {
  target: DialogTarget;
  regions: RegionNode[];
  onClose: () => void;
  onSaved: () => void;
}

/** Add a region or district, or edit a name / code. */
export default function RegionDialog({ target, regions, onClose, onSaved }: RegionDialogProps) {
  const t = useTranslations("regions");
  const tc = useTranslations("common");
  const toast = useToast();
  const fieldError = useFieldError();
  const editing = target?.mode === "edit" ? target.region : null;
  const type = editing?.type ?? (target?.mode === "new" ? target.type : "REGION");
  const [name, setName] = useState(editing?.name ?? "");
  const [code, setCode] = useState(editing?.code ?? "");
  const [parentId, setParentId] = useState(target?.mode === "new" ? (target.parentId ?? "") : (editing?.parentId ?? ""));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const codeLocked = Boolean(editing?.inUse);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      if (editing) {
        await api(`/api/regions/${editing.id}`, { method: "PATCH", body: { name, ...(codeLocked ? {} : { code }) } });
        toast.success(t("toasts.saved", { name }));
      } else {
        await api("/api/regions", { method: "POST", body: { name, code, type, parentId: type === "DISTRICT" ? parentId : null } });
        toast.success(t(type === "DISTRICT" ? "toasts.districtAdded" : "toasts.regionAdded", { name }));
      }
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) setErrors(err.errors);
      else toast.error(err instanceof Error ? err.message : tc("genericError"));
    } finally {
      setBusy(false);
    }
  };
  const err = (k: string) => fieldError(errors[k] ? { message: errors[k][0] } : undefined);

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? t(type === "DISTRICT" ? "editDistrict" : "editRegion") : t(type === "DISTRICT" ? "addDistrict" : "addRegion")}</DialogTitle>
            {type === "DISTRICT" && <DialogDescription>{t("districtHelp")}</DialogDescription>}
          </DialogHeader>
          <FieldGroup>
            {type === "DISTRICT" && !editing && (
              <Field data-invalid={Boolean(errors.parentId)}>
                <FieldLabel htmlFor="region-parent">{t("cols.region")}</FieldLabel>
                <OptionSelect id="region-parent" value={parentId} onChange={setParentId} options={regions.map((r) => ({ value: r.id, label: r.name }))} placeholder={t("chooseRegion")} />
                <FieldError errors={err("parentId")} />
              </Field>
            )}
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="region-name">{t("cols.name")}</FieldLabel>
              <Input id="region-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-invalid={Boolean(errors.name)} />
              <FieldError errors={err("name")} />
            </Field>
            <Field data-invalid={Boolean(errors.code)}>
              <FieldLabel htmlFor="region-code">{t("cols.code")}</FieldLabel>
              <Input id="region-code" value={code} maxLength={10} disabled={codeLocked} className="font-mono uppercase" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} aria-invalid={Boolean(errors.code)} />
              <FieldDescription>{codeLocked ? t("codeLocked") : t("codeHelp")}</FieldDescription>
              <FieldError errors={err("code")} />
            </Field>
          </FieldGroup>
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button type="button" variant="outline" onClick={onClose}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {editing ? tc("save") : t("add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
