"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ASK_MODES, type AskMode } from "@/lib/validation/survey";
import { useTranslations } from "next-intl";
import { Controller, type Control, type UseFormRegister } from "react-hook-form";

export interface WebValues {
  askRegion: AskMode;
  askCustomerType: AskMode;
  askPhone: AskMode;
  showBackButton: boolean;
  botCheck: boolean;
  abandonAfterHours: string;
  consent: string;
}

interface WebCardProps {
  /** The settings form's control/register (its values extend WebValues). */
  control: Control<WebValues>;
  register: UseFormRegister<WebValues>;
  readOnly: boolean;
  /** Consent text is survey content: it needs a draft once published. */
  contentLocked: boolean;
}

/** Web survey options: respondent details, consent, Back button, bot check. */
export default function WebCard({ control, register, readOnly, contentLocked }: WebCardProps) {
  const t = useTranslations("surveys.settings.web");
  const options = ASK_MODES.map((m) => ({ value: m, label: t(`ask.${m}`) }));
  const asks = [
    { name: "askRegion", label: t("askRegion") },
    { name: "askCustomerType", label: t("askCustomerType") },
    { name: "askPhone", label: t("askPhone") },
  ] as const;

  return (
    <ComponentCard title={t("title")} desc={t("desc")} className="xl:col-span-2">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {asks.map((a) => (
            <Field key={a.name} orientation="horizontal" className="justify-between">
              <FieldLabel htmlFor={`web-${a.name}`}>{a.label}</FieldLabel>
              <Controller
                control={control}
                name={a.name}
                render={({ field }) => (
                  <OptionSelect id={`web-${a.name}`} className="w-40" value={field.value} onChange={field.onChange} options={options} disabled={readOnly} />
                )}
              />
            </Field>
          ))}
          <label className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
            {t("showBackButton")}
            <Controller control={control} name="showBackButton" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} disabled={readOnly} />} />
          </label>
          <div>
            <label className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
              {t("botCheck")}
              <Controller control={control} name="botCheck" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} disabled={readOnly} />} />
            </label>
            <FieldDescription className="mt-1">{t("botCheckHint")}</FieldDescription>
          </div>
          <Field orientation="horizontal" className="justify-between">
            <FieldLabel htmlFor="web-abandon">{t("abandonAfter")}</FieldLabel>
            <Input id="web-abandon" type="number" min={1} max={720} className="w-28" {...register("abandonAfterHours")} />
          </Field>
        </div>

        <div className="space-y-4">
          {contentLocked ? (
            <>
              <p className="text-sm font-medium text-gray-800 dark:text-white/90">{t("consent")}</p>
              <p className="text-sm text-amber-700 dark:text-amber-400">{t("consentNeedsDraft")}</p>
            </>
          ) : (
            <Field>
              <FieldLabel htmlFor="consent">{t("consent")}</FieldLabel>
              <Textarea id="consent" rows={3} maxLength={1000} placeholder={t("consentPlaceholder")} {...register("consent")} />
            </Field>
          )}
          <FieldDescription>{t("consentHint")}</FieldDescription>
        </div>
      </div>
    </ComponentCard>
  );
}
