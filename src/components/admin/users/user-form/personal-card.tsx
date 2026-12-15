"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { useFieldError } from "@/lib/use-field-error";
import { useTranslations } from "next-intl";
import { Controller, type UseFormReturn } from "react-hook-form";
import type { UserFormValues } from "./types";

const PREFIX = "+252";

export default function PersonalCard({ form }: { form: UseFormReturn<UserFormValues> }) {
  const t = useTranslations("users");
  const fieldError = useFieldError();
  const {
    register,
    control,
    formState: { errors },
  } = form;

  return (
    <ComponentCard title={t("form.personal")}>
      <FieldGroup>
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor="name">
            {t("form.name")} <span className="text-red-500">*</span>
          </FieldLabel>
          <Input id="name" placeholder={t("form.namePlaceholder")} aria-invalid={errors.name ? true : undefined} {...register("name")} />
          <FieldError errors={fieldError(errors.name)} />
        </Field>

        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel htmlFor="email">
            {t("form.email")} <span className="text-red-500">*</span>
          </FieldLabel>
          <Input id="email" type="email" autoComplete="off" placeholder={t("form.emailPlaceholder")} aria-invalid={errors.email ? true : undefined} {...register("email")} />
          <FieldError errors={fieldError(errors.email)} />
        </Field>

        <Field data-invalid={Boolean(errors.phone)}>
          <FieldLabel htmlFor="phone">{t("form.phone")}</FieldLabel>
          <Controller
            control={control}
            name="phone"
            render={({ field }) => (
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <InputGroupText>{PREFIX}</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="phone"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder={t("form.phonePlaceholder")}
                  aria-invalid={errors.phone ? true : undefined}
                  value={field.value?.startsWith(PREFIX) ? field.value.slice(PREFIX.length) : (field.value ?? "")}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
                    field.onChange(digits ? `${PREFIX}${digits}` : "");
                  }}
                  onBlur={field.onBlur}
                />
              </InputGroup>
            )}
          />
          <FieldError errors={fieldError(errors.phone)} />
        </Field>

        <Field>
          <FieldLabel htmlFor="language">{t("form.language")}</FieldLabel>
          <Controller
            control={control}
            name="language"
            render={({ field }) => (
              <OptionSelect
                id="language"
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: "EN", label: t("language.EN") },
                  { value: "SO", label: t("language.SO") },
                ]}
              />
            )}
          />
        </Field>
      </FieldGroup>
    </ComponentCard>
  );
}
