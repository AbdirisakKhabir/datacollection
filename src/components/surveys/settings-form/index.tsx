"use client";

import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { ApiError, api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useFieldError } from "@/lib/use-field-error";
import type { Channel } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import type { RegionRef, SurveySummary } from "../common/types";
import ChannelPicker from "../new-survey-form/channel-picker";
import WebCard, { type WebValues } from "./web-card";

/** "YYYY-MM-DDTHH:mm" in Somaliland time (UTC+3, no daylight saving). */
const toLocal = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 16) : "");
const fromLocal = (v: string) => (v ? new Date(`${v}:00+03:00`).toISOString() : null);

interface Values extends WebValues {
  channels: Channel[];
  startAt: string;
  endAt: string;
  regionTarget: "ALL" | "SELECTED";
  regionIds: string[];
  quotas: Record<string, string>;
  responseLimit: string;
  minCompletionSeconds: string;
  allowMultipleAnswers: boolean;
  retry: string;
}

interface SettingsFormProps {
  survey: SurveySummary;
  regions: RegionRef[];
  /** The draft's SMS/USSD retry message and web consent text. */
  retry: string;
  consent: string;
}

export default function SettingsForm({ survey, regions, retry, consent }: SettingsFormProps) {
  const t = useTranslations("surveys");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const can = useCan();
  const fieldError = useFieldError();
  const readOnly = !can("surveys.update") || survey.status === "ARCHIVED";
  const contentLocked = survey.wasEverPublished && !survey.draft;
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const form = useForm<Values>({
    defaultValues: {
      channels: survey.channels,
      startAt: toLocal(survey.startAt),
      endAt: toLocal(survey.endAt),
      regionTarget: survey.regionTarget,
      regionIds: survey.regions.map((r) => r.id),
      quotas: Object.fromEntries(survey.quotas.map((q) => [q.regionId, String(q.target)])),
      responseLimit: survey.responseLimit?.toString() ?? "",
      minCompletionSeconds: survey.minCompletionSeconds?.toString() ?? "",
      allowMultipleAnswers: survey.allowMultipleAnswers,
      retry,
      askRegion: survey.askRegion,
      askCustomerType: survey.askCustomerType,
      askPhone: survey.askPhone,
      showBackButton: survey.showBackButton,
      botCheck: survey.botCheck,
      abandonAfterHours: String(survey.abandonAfterHours),
      consent,
    },
  });
  const v = useWatch({ control: form.control }) as Values;
  const targetRegions = v.regionTarget === "ALL" ? regions : regions.filter((r) => v.regionIds.includes(r.id));
  // Retry and consent texts are stored under the survey's (only) language.
  const textKey = survey.defaultLanguage;

  const onSubmit = async (values: Values) => {
    setErrors({});
    const quotas = Object.entries(values.quotas)
      .filter(([regionId, target]) => target && (values.regionTarget === "ALL" || values.regionIds.includes(regionId)))
      .map(([regionId, target]) => ({ regionId, target: Number(target) }));
    try {
      await api(`/api/surveys/${survey.id}/settings`, {
        method: "PATCH",
        body: {
          channels: values.channels,
          startAt: fromLocal(values.startAt),
          endAt: fromLocal(values.endAt),
          regionTarget: values.regionTarget,
          regionIds: values.regionTarget === "SELECTED" ? values.regionIds : [],
          quotas,
          responseLimit: values.responseLimit ? Number(values.responseLimit) : null,
          minCompletionSeconds: values.minCompletionSeconds ? Number(values.minCompletionSeconds) : null,
          allowMultipleAnswers: values.allowMultipleAnswers,
          askRegion: values.askRegion,
          askCustomerType: values.askCustomerType,
          askPhone: values.askPhone,
          showBackButton: values.showBackButton,
          botCheck: values.botCheck,
          abandonAfterHours: Number(values.abandonAfterHours) || 24,
          ...(contentLocked
            ? {}
            : {
                retry: { [textKey]: values.retry },
                consent: { [textKey]: values.consent },
              }),
        },
      });
      toast.success(t("toasts.settingsSaved"));
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e instanceof Error ? e.message : tc("genericError"));
    }
  };

  const err = (key: string) => fieldError(errors[key] ? { message: errors[key][0] } : undefined);

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-6">
      <fieldset disabled={readOnly} className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("settings.channels")}>
          <Controller control={form.control} name="channels" render={({ field }) => <ChannelPicker value={field.value} onChange={field.onChange} disabled={readOnly} />} />
          <FieldError errors={err("channels")} />
        </ComponentCard>

        <ComponentCard title={t("settings.schedule")} desc={t("settings.timezoneHint")}>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="start">{t("settings.start")}</FieldLabel>
              <Input id="start" type="datetime-local" {...form.register("startAt")} />
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Checkbox checked={!v.startAt} onCheckedChange={(on) => form.setValue("startAt", on ? "" : toLocal(new Date(Date.now() + 3_600_000).toISOString()))} />
                {t("settings.startWhenPublished")}
              </label>
            </Field>
            <Field data-invalid={Boolean(errors.endAt)}>
              <FieldLabel htmlFor="end">{t("settings.end")}</FieldLabel>
              <Input id="end" type="datetime-local" {...form.register("endAt")} />
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <Checkbox checked={!v.endAt} onCheckedChange={(on) => form.setValue("endAt", on ? "" : toLocal(new Date(Date.now() + 30 * 86_400_000).toISOString()))} />
                {t("settings.noEnd")}
              </label>
              <FieldError errors={err("endAt")} />
            </Field>
          </div>
        </ComponentCard>

        <ComponentCard title={t("settings.regions")}>
          <Controller
            control={form.control}
            name="regionTarget"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange} className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><RadioGroupItem value="ALL" />{t("settings.allRegions")}</label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"><RadioGroupItem value="SELECTED" />{t("settings.selectedRegions")}</label>
              </RadioGroup>
            )}
          />
          {v.regionTarget === "SELECTED" && (
            <Controller
              control={form.control}
              name="regionIds"
              render={({ field }) => (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {regions.map((r) => (
                    <label key={r.id} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                      <Checkbox checked={field.value.includes(r.id)} onCheckedChange={(on) => field.onChange(on ? [...field.value, r.id] : field.value.filter((x) => x !== r.id))} />
                      {r.name}
                    </label>
                  ))}
                </div>
              )}
            />
          )}
          <FieldError errors={err("regionIds")} />
        </ComponentCard>

        <ComponentCard title={t("settings.quotas")} desc={t("settings.quotaNote")}>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 dark:text-gray-400">
                <th className="pb-2 text-start font-medium">{t("settings.quotaRegion")}</th>
                <th className="pb-2 text-start font-medium">{t("settings.quotaTarget")}</th>
              </tr>
            </thead>
            <tbody>
              {targetRegions.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 pe-3 text-gray-700 dark:text-gray-300">{r.name}</td>
                  <td className="py-1.5">
                    <Input type="number" min={1} className="h-9 w-32" aria-label={`${t("settings.quotaTarget")} ${r.name}`} {...form.register(`quotas.${r.id}`)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Field className="mt-4">
            <FieldLabel htmlFor="limit">{t("settings.responseLimit")}</FieldLabel>
            <Input id="limit" type="number" min={1} className="w-40" placeholder={t("settings.noLimit")} {...form.register("responseLimit")} />
          </Field>
          <FieldError errors={err("quotas")} />
        </ComponentCard>

        <ComponentCard title={t("settings.quality")}>
          <Field>
            <FieldLabel htmlFor="min-time">{t("settings.minCompletion")}</FieldLabel>
            <Input id="min-time" type="number" min={0} className="w-40" {...form.register("minCompletionSeconds")} />
          </Field>
          <label className="mt-4 flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
            {t("settings.allowMultiple")}
            <Controller control={form.control} name="allowMultipleAnswers" render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} disabled={readOnly} />} />
          </label>
        </ComponentCard>

        <ComponentCard title={t("settings.messages")}>
          {contentLocked ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">{t("settings.messagesNeedDraft")}</p>
          ) : (
            <Field>
              <FieldLabel htmlFor="retry">{t("settings.retryMessage")}</FieldLabel>
              <Input id="retry" maxLength={160} placeholder={t("settings.retryPlaceholder")} {...form.register("retry")} />
            </Field>
          )}
        </ComponentCard>
        {survey.channels.includes("WEB") && (
          <WebCard
            control={form.control as unknown as Control<WebValues>}
            register={form.register as unknown as UseFormRegister<WebValues>}
            readOnly={readOnly}
            contentLocked={contentLocked}
          />
        )}
      </fieldset>

      {!readOnly && (
        <div className="sticky bottom-4 z-30 flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-900">
          <FieldDescription>{survey.status === "LIVE" ? t("settings.liveNote") : ""}</FieldDescription>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? t("settings.saving") : t("settings.save")}
          </Button>
        </div>
      )}

    </form>
  );
}
