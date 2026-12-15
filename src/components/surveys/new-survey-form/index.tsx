"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { useCan } from "@/lib/can";
import { createSurveySchema } from "@/lib/validation/survey";
import type { CategoryOption } from "../common/types";
import type { Channel } from "@/server/survey-engine";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import ChannelPicker from "./channel-picker";

interface SurveyRef {
  id: string;
  code: string;
  title: string;
}

interface Values {
  title: string;
  categoryId: string;
  description: string;
  channels: Channel[];
  copyFromSurveyId: string;
}

export default function NewSurveyForm({ surveys, categories }: { surveys: SurveyRef[]; categories: CategoryOption[] }) {
  const t = useTranslations("surveys");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const fieldError = useFieldError();
  const can = useCan();
  const [startFrom, setStartFrom] = useState<"blank" | "copy">("blank");

  const form = useForm<Values>({
    resolver: zodResolver(createSurveySchema) as unknown as Resolver<Values>,
    defaultValues: {
      title: "",
      categoryId: "",
      description: "",
      channels: ["WEB", "SMS"],
      copyFromSurveyId: "",
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = async (values: Values) => {
    try {
      const res = await api<{ data: { id: string; code: string } }>("/api/surveys", {
        method: "POST",
        body: {
          ...values,
          categoryId: values.categoryId || null,
          copyFromSurveyId: startFrom === "copy" ? values.copyFromSurveyId || null : null,
        },
      });
      toast.success(t("toasts.created", { code: res.data.code }));
      router.push(`/surveys/${res.data.id}/builder`);
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="mx-auto max-w-3xl space-y-6">
      <ComponentCard>
        <FieldGroup>
          <Field data-invalid={Boolean(errors.title)}>
            <FieldLabel htmlFor="title">
              {t("newForm.name")} <span className="text-red-500">*</span>
            </FieldLabel>
            <Input id="title" placeholder={t("newForm.namePlaceholder")} aria-invalid={errors.title ? true : undefined} {...form.register("title")} />
            <FieldDescription>{t("newForm.nameHint")}</FieldDescription>
            <FieldError errors={fieldError(errors.title)} />
          </Field>

          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="category">{t("newForm.category")}</FieldLabel>
              {can("surveys.update") && (
                <Link href="/surveys/categories" className="text-xs font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">
                  {t("categoriesPage.manage")}
                </Link>
              )}
            </div>
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <OptionSelect
                  id="category"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("newForm.categoryPlaceholder")}
                  options={categories.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name }))}
                />
              )}
            />
            <FieldError errors={fieldError(errors.categoryId)} />
          </Field>

          <Field>
            <FieldLabel htmlFor="description">{t("newForm.description")}</FieldLabel>
            <Textarea id="description" rows={3} placeholder={t("newForm.descriptionPlaceholder")} {...form.register("description")} />
          </Field>

          <Field>
            <FieldLabel>{t("newForm.channels")}</FieldLabel>
            <Controller
              control={form.control}
              name="channels"
              render={({ field }) => <ChannelPicker value={field.value} onChange={field.onChange} />}
            />
          </Field>

          <Field>
            <FieldLabel>{t("newForm.startFrom")}</FieldLabel>
            <RadioGroup value={startFrom} onValueChange={(v) => setStartFrom(v as "blank" | "copy")} className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <RadioGroupItem value="blank" />
                {t("newForm.blank")}
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <RadioGroupItem value="copy" />
                {t("newForm.copy")}
              </label>
            </RadioGroup>
            {startFrom === "copy" && (
              <Controller
                control={form.control}
                name="copyFromSurveyId"
                render={({ field }) => (
                  <Combobox
                    items={surveys}
                    value={surveys.find((s) => s.id === field.value) ?? null}
                    onValueChange={(s: SurveyRef | null) => field.onChange(s?.id ?? "")}
                    itemToStringLabel={(s: SurveyRef) => `${s.code} · ${s.title}`}
                    isItemEqualToValue={(a: SurveyRef, b: SurveyRef) => a.id === b.id}
                  >
                    <ComboboxInput placeholder={t("newForm.copyPlaceholder")} aria-label={t("newForm.copy")} />
                    <ComboboxContent>
                      <ComboboxEmpty>{t("newForm.noSurveys")}</ComboboxEmpty>
                      <ComboboxList>
                        {(s: SurveyRef) => (
                          <ComboboxItem key={s.id} value={s}>
                            <span className="font-mono text-xs text-gray-500">{s.code}</span> {s.title}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                )}
              />
            )}
          </Field>
        </FieldGroup>
      </ComponentCard>

      <div className="flex justify-end gap-3">
        <Link href="/surveys" className={buttonVariants({ variant: "outline" })}>
          {t("newForm.cancel")}
        </Link>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t("newForm.creating") : t("newForm.create")}
        </Button>
      </div>
    </form>
  );
}
