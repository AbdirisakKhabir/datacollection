"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import PasswordInput from "@/components/common/password-input";
import PasswordStrength from "@/components/common/password-strength";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useFieldError } from "@/lib/use-field-error";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import type { RegionOption, RoleOption } from "../types";
import RoleSheet from "./role-sheet";
import type { UserFormValues } from "./types";

interface AccessCardProps {
  form: UseFormReturn<UserFormValues>;
  mode: "create" | "edit";
  roles: RoleOption[];
  regions: RegionOption[];
  rolePermissions: Record<string, string[]>;
  isSelf: boolean;
}

export default function AccessCard({ form, mode, roles, regions, rolePermissions, isSelf }: AccessCardProps) {
  const t = useTranslations("users.form");
  const fieldError = useFieldError();
  const [sheetOpen, setSheetOpen] = useState(false);
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const [roleId, regionScope, generatePassword, password] = useWatch({
    control,
    name: ["roleId", "regionScope", "generatePassword", "password"],
  });
  const role = roles.find((r) => r.id === roleId) ?? null;

  return (
    <ComponentCard title={t("access")}>
      <FieldGroup>
        <Field data-invalid={Boolean(errors.roleId)}>
          <FieldLabel htmlFor="roleId">
            {t("role")} <span className="text-red-500">*</span>
          </FieldLabel>
          <Controller
            control={control}
            name="roleId"
            render={({ field }) => (
              <OptionSelect
                id="roleId"
                value={field.value}
                onChange={field.onChange}
                options={roles.map((r) => ({ value: r.id, label: r.name }))}
                placeholder={t("rolePlaceholder")}
                disabled={isSelf}
                invalid={Boolean(errors.roleId)}
              />
            )}
          />
          {role && (
            <FieldDescription>
              {role.description}{" "}
              <button
                type="button"
                className="font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400"
                onClick={() => setSheetOpen(true)}
              >
                {t("seeRole")}
              </button>
            </FieldDescription>
          )}
          {isSelf && <FieldDescription>{t("selfRoleHint")}</FieldDescription>}
          <FieldError errors={fieldError(errors.roleId)} />
        </Field>

        <FieldSet>
          <FieldLegend variant="label">{t("regionAccess")}</FieldLegend>
          <Controller
            control={control}
            name="regionScope"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange} className="flex flex-wrap gap-6">
                <Field orientation="horizontal" className="w-auto">
                  <RadioGroupItem value="ALL" id="scope-all" />
                  <FieldLabel htmlFor="scope-all" className="font-normal">{t("allRegions")}</FieldLabel>
                </Field>
                <Field orientation="horizontal" className="w-auto">
                  <RadioGroupItem value="SELECTED" id="scope-selected" />
                  <FieldLabel htmlFor="scope-selected" className="font-normal">{t("selectedRegions")}</FieldLabel>
                </Field>
              </RadioGroup>
            )}
          />
          {regionScope === "SELECTED" && (
            <Controller
              control={control}
              name="regionIds"
              render={({ field }) => (
                <div
                  role="group"
                  aria-label={t("selectedRegions")}
                  className="grid grid-cols-2 gap-3 rounded-xl border border-gray-200 p-4 sm:grid-cols-3 dark:border-gray-800"
                >
                  {regions.map((region) => {
                    const checked = field.value.includes(region.id);
                    return (
                      <Field key={region.id} orientation="horizontal" className="w-auto">
                        <Checkbox
                          id={`region-${region.id}`}
                          checked={checked}
                          onCheckedChange={(next) =>
                            field.onChange(
                              next ? [...field.value, region.id] : field.value.filter((id) => id !== region.id),
                            )
                          }
                        />
                        <FieldLabel htmlFor={`region-${region.id}`} className="font-normal">
                          {region.name}
                        </FieldLabel>
                      </Field>
                    );
                  })}
                </div>
              )}
            />
          )}
          <FieldError errors={fieldError(errors.regionIds as { message?: string } | undefined)} />
        </FieldSet>

        <Field orientation="horizontal" className="items-center justify-between">
          <div>
            <FieldLabel htmlFor="status">{t("status")}</FieldLabel>
            <FieldDescription>{t("statusHint")}</FieldDescription>
          </div>
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600 dark:text-gray-400">
                  {field.value === "ACTIVE" ? t("active") : t("inactive")}
                </span>
                <Switch
                  id="status"
                  checked={field.value === "ACTIVE"}
                  onCheckedChange={(on) => field.onChange(on ? "ACTIVE" : "INACTIVE")}
                  disabled={isSelf}
                />
              </div>
            )}
          />
        </Field>

        {mode === "create" && (
          <FieldSet>
            <FieldLegend variant="label">{t("password")}</FieldLegend>
            <Controller
              control={control}
              name="generatePassword"
              render={({ field }) => (
                <RadioGroup
                  value={field.value ? "generate" : "set"}
                  onValueChange={(v) => field.onChange(v === "generate")}
                  className="flex flex-col gap-3"
                >
                  <Field orientation="horizontal" className="w-auto">
                    <RadioGroupItem value="generate" id="pw-generate" />
                    <FieldLabel htmlFor="pw-generate" className="font-normal">{t("generate")}</FieldLabel>
                  </Field>
                  <Field orientation="horizontal" className="w-auto">
                    <RadioGroupItem value="set" id="pw-set" />
                    <FieldLabel htmlFor="pw-set" className="font-normal">{t("setPassword")}</FieldLabel>
                  </Field>
                </RadioGroup>
              )}
            />
            {!generatePassword && (
              <Field data-invalid={Boolean(errors.password)}>
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  placeholder={t("passwordPlaceholder")}
                  aria-label={t("password")}
                  aria-invalid={errors.password ? true : undefined}
                  {...register("password")}
                />
                <PasswordStrength password={password ?? ""} />
                <FieldError errors={fieldError(errors.password)} />
              </Field>
            )}
          </FieldSet>
        )}
      </FieldGroup>

      <RoleSheet
        role={role}
        permissions={role ? (rolePermissions[role.id] ?? []) : []}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </ComponentCard>
  );
}
