"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { ApiError, api } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import EmailTest from "./email-test";
import GroupNav from "./group-nav";
import LogoField from "./logo-field";
import SettingField from "./setting-field";
import type { GroupData, SettingItem } from "./types";

interface SettingsPageProps {
  groups: readonly string[];
  locked: readonly string[];
  initial: GroupData;
  me: { email: string };
  logoUrl: string;
}

const editable = (items: SettingItem[]) => Object.fromEntries(items.filter((i) => i.input.kind !== "logo").map((i) => [i.key, i.secret ? "" : i.value]));

/** Settings › one group: a form with Save and "Reset to default" per setting (spec §4.2). */
export default function SettingsPage({ groups, locked, initial, me, logoUrl }: SettingsPageProps) {
  const t = useTranslations("settings");
  const toast = useToast();
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [values, setValues] = useState<Record<string, unknown>>(() => editable(initial.items));
  const [reset, setReset] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const group = data.group;
  const disabled = !data.canEdit;
  const original = editable(data.items);
  const changed = Object.keys(values).filter((k) => JSON.stringify(values[k]) !== JSON.stringify(original[k]));
  const dirty = changed.length > 0 || reset.length > 0;

  const save = async (confirmed = false) => {
    setSaving(true);
    setErrors({});
    try {
      const res = await api<{ data: { changed: number; items: SettingItem[] } }>(`/api/settings/${group}`, {
        method: "PUT",
        body: { values: Object.fromEntries(changed.map((k) => [k, values[k]])), reset, confirmed },
      });
      setData({ ...data, items: res.data.items });
      setValues(editable(res.data.items));
      setReset([]);
      setConfirm(null);
      toast.success(res.data.changed ? t("saved") : t("noChanges"));
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.body.code === "confirm_required") {
        setConfirm(e.message);
      } else if (e instanceof ApiError && e.status === 422) {
        setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])));
        toast.error(t("fixErrors"));
      } else toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <GroupNav groups={groups} active={group} locked={locked} />
        </div>
        <div className="space-y-6 lg:col-span-3">
          <ComponentCard title={t(`groups.${group}`)} desc={t(`groupHelp.${group}`)}>
            {disabled && <p className="mb-4 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:bg-white/3 dark:text-gray-400">{locked.includes(group) ? t("superAdminOnlyNote") : t("readOnly")}</p>}
            {group === "quality" && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("qualityNote")}</p>}
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {data.items.map((item) =>
                item.input.kind === "logo" ? (
                  <div key={item.key} className="grid grid-cols-1 gap-3 py-5 first:pt-0 lg:grid-cols-5">
                    <div className="lg:col-span-2">
                      <p className="text-sm font-medium text-gray-800 dark:text-white/90">{t("fields.org_logo.label")}</p>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("fields.org_logo.help")}</p>
                    </div>
                    <div className="lg:col-span-3">
                      <LogoField url={logoUrl} disabled={disabled} isCustom={item.source === "stored"} onChanged={() => router.refresh()} />
                    </div>
                  </div>
                ) : (
                  <SettingField
                    key={item.key}
                    item={item}
                    value={values[item.key]}
                    error={errors[item.key]}
                    disabled={disabled}
                    roles={data.options.roles}
                    resetting={reset.includes(item.key)}
                    onChange={(v) => setValues((s) => ({ ...s, [item.key]: v }))}
                    onReset={() => setReset((r) => [...r, item.key])}
                  />
                ),
              )}
            </div>
            {!disabled && (
              <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-5 dark:border-gray-800">
                {dirty && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setValues(original);
                      setReset([]);
                      setErrors({});
                    }}
                  >
                    {t("discard")}
                  </Button>
                )}
                <Button onClick={() => save()} disabled={!dirty || saving}>
                  {saving ? t("saving") : t("save")}
                </Button>
              </div>
            )}
          </ComponentCard>
          {group === "email" && <EmailTest email={me.email} disabled={disabled || dirty} />}
        </div>
      </div>
      <ConfirmDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)} title={t("retentionConfirmTitle")} description={confirm ?? ""} confirmLabel={t("continue")} destructive pending={saving} onConfirm={() => save(true)} />
    </>
  );
}
