"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { createRoleSchema, type CreateRoleInput } from "@/lib/validation/role";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import type { RoleDetails } from "./types";

export type RoleDialogMode =
  | { kind: "create"; copyFrom?: { id: string; name: string } }
  | { kind: "rename"; role: { id: string; name: string; description: string | null } };

interface RoleDialogProps {
  mode: RoleDialogMode | null;
  roles: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (role: RoleDetails, kind: "create" | "rename") => void;
}

type Values = { name: string; description: string; copyFromRoleId: string };

/** New role, Duplicate and Rename all use this dialog. */
export default function RoleDialog({ mode, roles, onClose, onSaved }: RoleDialogProps) {
  const t = useTranslations("roles.dialog");
  const tc = useTranslations("common");
  const toast = useToast();
  const fieldError = useFieldError();

  const form = useForm<Values>({
    resolver: zodResolver(createRoleSchema) as unknown as Resolver<Values>,
    defaultValues: { name: "", description: "", copyFromRoleId: "" },
  });

  useEffect(() => {
    if (!mode) return;
    if (mode.kind === "rename") {
      form.reset({ name: mode.role.name, description: mode.role.description ?? "", copyFromRoleId: "" });
    } else {
      form.reset({
        name: mode.copyFrom ? `${mode.copyFrom.name} copy` : "",
        description: "",
        copyFromRoleId: mode.copyFrom?.id ?? "",
      });
    }
  }, [mode, form]);

  const onSubmit = async (values: Values) => {
    if (!mode) return;
    try {
      if (mode.kind === "rename") {
        const res = await api<{ data: RoleDetails }>(`/api/roles/${mode.role.id}`, {
          method: "PATCH",
          body: { name: values.name, description: values.description } satisfies CreateRoleInput,
        });
        onSaved(res.data, "rename");
      } else {
        const res = await api<{ data: RoleDetails }>("/api/roles", { method: "POST", body: values });
        onSaved(res.data, "create");
      }
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  const { errors, isSubmitting } = form.formState;
  const title =
    mode?.kind === "rename"
      ? t("renameTitle")
      : mode?.copyFrom
        ? t("duplicateTitle", { name: mode.copyFrom.name })
        : t("newTitle");

  return (
    <Dialog open={Boolean(mode)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="role-name">{t("name")}</FieldLabel>
              <Input id="role-name" placeholder={t("namePlaceholder")} aria-invalid={errors.name ? true : undefined} {...form.register("name")} />
              <FieldError errors={fieldError(errors.name)} />
            </Field>
            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="role-description">{t("description")}</FieldLabel>
              <Textarea id="role-description" rows={3} placeholder={t("descriptionPlaceholder")} {...form.register("description")} />
              <FieldError errors={fieldError(errors.description)} />
            </Field>
            {mode?.kind === "create" && (
              <Field>
                <FieldLabel htmlFor="role-copy">{t("copyFrom")}</FieldLabel>
                <Controller
                  control={form.control}
                  name="copyFromRoleId"
                  render={({ field }) => (
                    <OptionSelect
                      id="role-copy"
                      value={field.value}
                      onChange={field.onChange}
                      options={roles.map((r) => ({ value: r.id, label: r.name }))}
                      allLabel={t("noCopy")}
                    />
                  )}
                />
              </Field>
            )}
          </FieldGroup>
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button type="button" variant="outline" onClick={onClose}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {mode?.kind === "rename" ? t("save") : t("create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
