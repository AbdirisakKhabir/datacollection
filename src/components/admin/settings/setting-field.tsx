"use client";

import OptionSelect from "@/components/common/option-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { QUALITY_CHECKS } from "@/server/settings/registry";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { fieldId, type SettingItem } from "./types";

interface SettingFieldProps {
  item: SettingItem;
  value: unknown;
  error?: string;
  disabled: boolean;
  roles: string[];
  /** Waiting to go back to the default on save. */
  resetting: boolean;
  onChange: (value: unknown) => void;
  onReset: () => void;
}

const SOURCE = { stored: "success", env: "warning", default: "gray" } as const;

/** One setting: label, help, the right input, where the value comes from, and Reset. */
export default function SettingField({ item, value, error, disabled, roles, resetting, onChange, onReset }: SettingFieldProps) {
  const t = useTranslations("settings");
  const tf = useTranslations("responses.review.flags");
  const id = fieldId(item.key);
  const [changing, setChanging] = useState(false);
  const input = item.input;
  const htmlId = `setting-${id}`;

  const control = (() => {
    switch (input.kind) {
      case "text":
        return <Input id={htmlId} value={String(value ?? "")} maxLength={input.maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} />;
      case "textarea":
        return <Textarea id={htmlId} rows={3} value={String(value ?? "")} maxLength={input.maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
      case "number":
        return (
          <div className="flex items-center gap-2">
            <Input id={htmlId} type="number" className="w-36" min={input.min} max={input.max} step={input.step ?? 1} value={value === "" || value == null ? "" : String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} aria-invalid={Boolean(error)} />
            {input.unit && <span className="text-sm text-gray-500 dark:text-gray-400">{t.has(`units.${input.unit}`) ? t(`units.${input.unit}`) : input.unit}</span>}
          </div>
        );
      case "switch":
        return <Switch id={htmlId} checked={Boolean(value)} disabled={disabled} onCheckedChange={(on) => onChange(on)} />;
      case "select":
        return (
          <OptionSelect
            className="max-w-sm"
            value={String(value ?? "")}
            onChange={(v) => onChange(v)}
            options={input.options.map((o) => ({ value: o, label: t.has(`options.${id}.${o}`) ? t(`options.${id}.${o}`) : o }))}
            ariaLabel={t(`fields.${id}.label`)}
            disabled={disabled}
          />
        );
      case "multiselect": {
        const options = input.options === "roles" ? roles : input.options === "qualityChecks" ? [...QUALITY_CHECKS] : [...input.options];
        const selected = new Set((value as string[]) ?? []);
        return (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <label key={o} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <Checkbox
                  checked={selected.has(o)}
                  disabled={disabled}
                  onCheckedChange={(on) => {
                    const next = new Set(selected);
                    if (on) next.add(o);
                    else next.delete(o);
                    onChange(options.filter((x) => next.has(x)));
                  }}
                />
                {input.options === "qualityChecks" && tf.has(o) ? tf(o) : o}
              </label>
            ))}
          </div>
        );
      }
      case "tags":
        return (
          <Textarea
            id={htmlId}
            rows={2}
            disabled={disabled}
            value={((value as string[]) ?? []).join("\n")}
            onChange={(e) => onChange(e.target.value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean))}
            placeholder={t("tagsHint")}
          />
        );
      case "password":
        return item.hasValue && !changing ? (
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm text-gray-600 dark:text-gray-400">••••••• {t("saved")}</span>
            {!disabled && (
              <Button size="sm" variant="outline" onClick={() => setChanging(true)}>
                {t("change")}
              </Button>
            )}
          </div>
        ) : (
          <Input id={htmlId} type="password" autoComplete="new-password" className="max-w-sm" value={String(value ?? "")} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
        );
      case "logo":
        return null;
    }
  })();

  return (
    <div className={cn("grid grid-cols-1 gap-3 py-5 first:pt-0 last:pb-0 lg:grid-cols-5", resetting && "opacity-60")}>
      <div className="lg:col-span-2">
        <label htmlFor={htmlId} className="text-sm font-medium text-gray-800 dark:text-white/90">
          {t(`fields.${id}.label`)}
        </label>
        {t.has(`fields.${id}.help`) && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t(`fields.${id}.help`)}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge size="sm" color={SOURCE[item.source]}>
            {item.source === "env" ? t("source.env", { name: item.envName ?? "" }) : t(`source.${item.source}`)}
          </Badge>
          {item.source === "stored" && !disabled && !resetting && (
            <button type="button" onClick={onReset} className="text-xs font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">
              {t("resetToDefault")}
            </button>
          )}
          {resetting && <span className="text-xs text-gray-500">{t("willReset")}</span>}
        </div>
      </div>
      <div className="lg:col-span-3">
        {control}
        {error && <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">{error}</p>}
      </div>
    </div>
  );
}
