"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useFieldError } from "@/lib/use-field-error";
import { updateSurveySchema } from "@/lib/validation/survey";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm, type Resolver } from "react-hook-form";
import type { CategoryOption, SurveySummary } from "../common/types";

type Values = { title: string; categoryId: string; description: string };

/** Title, category and description of a survey. */
export default function DetailsCard({ survey, categories }: { survey: SurveySummary; categories: CategoryOption[] }) {
  const t = useTranslations("surveys");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const can = useCan();
  const fieldError = useFieldError();
  const readOnly = !can("surveys.update") || survey.status === "ARCHIVED";

  const form = useForm<Values>({
    resolver: zodResolver(updateSurveySchema) as unknown as Resolver<Values>,
    defaultValues: { title: survey.title, categoryId: survey.category?.id ?? "", description: survey.description ?? "" },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  // Active categories, plus the survey's own even if it was deactivated.
  const options = categories
    .filter((c) => c.isActive || c.id === survey.category?.id)
    .map((c) => ({ value: c.id, label: c.isActive ? c.name : `${c.name} (${t("categoriesPage.inactive")})` }));

  const onSubmit = async (values: Values) => {
    try {
      await api(`/api/surveys/${survey.id}`, {
        method: "PATCH",
        body: { title: values.title, categoryId: values.categoryId || null, description: values.description },
      });
      toast.success(t("toasts.settingsSaved"));
      form.reset(values);
      router.refresh();
    } catch (e) {
      if (!applyFieldErrors(e, form.setError)) toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  return (
    <ComponentCard title={t("settings.details")}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <fieldset disabled={readOnly}>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Field data-invalid={Boolean(errors.title)}>
                <FieldLabel htmlFor="details-title">{t("newForm.name")}</FieldLabel>
                <Input id="details-title" aria-invalid={errors.title ? true : undefined} {...form.register("title")} />
                <FieldError errors={fieldError(errors.title)} />
              </Field>
              <Field data-invalid={Boolean(errors.categoryId)}>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="details-category">{t("newForm.category")}</FieldLabel>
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
                      id="details-category"
                      value={field.value}
                      onChange={(v) => field.onChange(v)}
                      options={options}
                      allLabel={t("settings.noCategory")}
                      disabled={readOnly}
                    />
                  )}
                />
                <FieldError errors={fieldError(errors.categoryId)} />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="details-description">{t("newForm.description")}</FieldLabel>
              <Textarea id="details-description" rows={2} {...form.register("description")} />
            </Field>
          </FieldGroup>
          {!readOnly && (
            <div className="mt-5 flex justify-end">
              <Button type="submit" disabled={!isDirty || isSubmitting}>
                {isSubmitting ? t("settings.saving") : t("settings.saveDetails")}
              </Button>
            </div>
          )}
        </fieldset>
      </form>
    </ComponentCard>
  );
}
