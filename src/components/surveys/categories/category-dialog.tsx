"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { createCategorySchema } from "@/lib/validation/survey-category";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useForm, type Resolver } from "react-hook-form";
import type { CategoryRow } from "./types";

interface CategoryDialogProps {
  /** null = closed, "new" = create, a row = edit. */
  target: CategoryRow | "new" | null;
  onClose: () => void;
  onSaved: (row: CategoryRow, created: boolean) => void;
}

type Values = { name: string; description: string };

export default function CategoryDialog({ target, onClose, onSaved }: CategoryDialogProps) {
  const t = useTranslations("surveys.categoriesPage");
  const tc = useTranslations("common");
  const toast = useToast();
  const fieldError = useFieldError();
  const form = useForm<Values>({
    resolver: zodResolver(createCategorySchema) as unknown as Resolver<Values>,
    defaultValues: { name: "", description: "" },
  });

  useEffect(() => {
    if (!target) return;
    form.reset(target === "new" ? { name: "", description: "" } : { name: target.name, description: target.description ?? "" });
  }, [target, form]);

  const onSubmit = async (values: Values) => {
    try {
      if (target === "new") {
        const res = await api<{ data: CategoryRow }>("/api/survey-categories", { method: "POST", body: values });
        onSaved(res.data, true);
      } else if (target) {
        const res = await api<{ data: CategoryRow }>(`/api/survey-categories/${target.id}`, {
          method: "PATCH",
          body: { ...values, isActive: target.isActive },
        });
        onSaved(res.data, false);
      }
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  const { errors, isSubmitting } = form.formState;

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{target === "new" ? t("newTitle") : t("editTitle")}</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel htmlFor="category-name">
                {t("name")} <span className="text-red-500">*</span>
              </FieldLabel>
              <Input id="category-name" placeholder={t("namePlaceholder")} aria-invalid={errors.name ? true : undefined} {...form.register("name")} />
              <FieldError errors={fieldError(errors.name)} />
            </Field>
            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="category-description">{t("description")}</FieldLabel>
              <Textarea id="category-description" rows={3} placeholder={t("descriptionPlaceholder")} {...form.register("description")} />
              <FieldError errors={fieldError(errors.description)} />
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
