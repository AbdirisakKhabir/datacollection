"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { createShareLinkSchema, SHARE_SOURCES } from "@/lib/validation/share-link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import type { RegionRef } from "../common/types";
import type { ShareLinkRow } from "./types";

interface LinkDialogProps {
  surveyId: string;
  regions: RegionRef[];
  /** null = closed, "new" = create, a row = edit. */
  target: ShareLinkRow | "new" | null;
  onClose: () => void;
  onSaved: (row: ShareLinkRow, created: boolean) => void;
}

type Values = { name: string; source: string; presetRegionId: string; expiresAt: string };

/** "YYYY-MM-DDTHH:mm" in Somaliland time (UTC+3). */
const toLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(`${v}:00+03:00`).toISOString() : null);

export default function LinkDialog({ surveyId, regions, target, onClose, onSaved }: LinkDialogProps) {
  const t = useTranslations("share");
  const tc = useTranslations("common");
  const toast = useToast();
  const fieldError = useFieldError();
  const form = useForm<Values>({
    resolver: zodResolver(createShareLinkSchema) as unknown as Resolver<Values>,
    defaultValues: { name: "", source: "WHATSAPP", presetRegionId: "", expiresAt: "" },
  });
  const isDefault = target !== "new" && target?.source === "DEFAULT";

  useEffect(() => {
    if (!target) return;
    form.reset(
      target === "new"
        ? { name: "", source: "WHATSAPP", presetRegionId: "", expiresAt: "" }
        : {
            name: target.name,
            source: target.source === "DEFAULT" ? "OTHER" : target.source,
            presetRegionId: target.presetRegion?.id ?? "",
            expiresAt: toLocal(target.expiresAt),
          },
    );
  }, [target, form]);

  const onSubmit = async (values: Values) => {
    const body = {
      name: values.name,
      ...(isDefault ? {} : { source: values.source }),
      presetRegionId: values.presetRegionId || null,
      expiresAt: fromLocal(values.expiresAt),
    };
    try {
      if (target === "new") {
        const res = await api<{ data: ShareLinkRow }>(`/api/surveys/${surveyId}/share-links`, { method: "POST", body });
        onSaved(res.data, true);
      } else if (target) {
        const res = await api<{ data: ShareLinkRow }>(`/api/share-links/${target.id}`, { method: "PATCH", body });
        onSaved(res.data, false);
      }
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  const { errors, isSubmitting } = form.formState;
  const sources = SHARE_SOURCES.filter((s) => s !== "DEFAULT").map((s) => ({ value: s, label: t(`sources.${s}`) }));

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{target === "new" ? t("newTitle") : t("editTitle")}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="link-name">
                {t("name")} <span className="text-red-500">*</span>
              </FieldLabel>
              <Input id="link-name" placeholder={t("namePlaceholder")} aria-invalid={errors.name ? true : undefined} {...form.register("name")} />
              <FieldError errors={fieldError(errors.name)} />
            </Field>
            {!isDefault && (
              <Field>
                <FieldLabel htmlFor="link-source">{t("source")}</FieldLabel>
                <Controller control={form.control} name="source" render={({ field }) => <OptionSelect id="link-source" value={field.value} onChange={field.onChange} options={sources} />} />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="link-region">{t("presetRegion")}</FieldLabel>
              <Controller
                control={form.control}
                name="presetRegionId"
                render={({ field }) => (
                  <OptionSelect id="link-region" value={field.value} onChange={field.onChange} allLabel={t("noPresetRegion")} options={regions.map((r) => ({ value: r.id, label: r.name }))} />
                )}
              />
              <FieldDescription>{t("presetRegionHint")}</FieldDescription>
            </Field>
            <Field data-invalid={Boolean(errors.expiresAt)}>
              <FieldLabel htmlFor="link-expires">{t("expires")}</FieldLabel>
              <Input id="link-expires" type="datetime-local" {...form.register("expiresAt")} />
              <FieldDescription>{t("expiresHint")}</FieldDescription>
              <FieldError errors={fieldError(errors.expiresAt)} />
            </Field>
          </FieldGroup>
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button type="button" variant="outline" onClick={onClose}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {target === "new" ? t("create") : tc("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
