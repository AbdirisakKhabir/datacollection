"use client";

import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface Pref {
  type: string;
  inApp: boolean;
  email: boolean;
  locked: boolean;
}

/** Per type: In app on/off and Email on/off (spec §6.3). */
export default function Preferences() {
  const t = useTranslations("notifications");
  const toast = useToast();
  const [edits, setEdits] = useState<Record<string, Partial<Pref>>>({});
  const [saving, setSaving] = useState(false);
  const { data, refetch } = useQuery({ queryKey: ["notification-prefs"], queryFn: () => api<{ data: Pref[] }>("/api/notifications/preferences").then((r) => r.data) });
  const rows = (data ?? []).map((p) => ({ ...p, ...edits[p.type] }));
  const dirty = Object.keys(edits).length > 0;

  const save = async () => {
    setSaving(true);
    try {
      await api("/api/notifications/preferences", { method: "PUT", body: { preferences: rows.map(({ type, inApp, email }) => ({ type, inApp, email })) } });
      setEdits({});
      await refetch();
      toast.success(t("prefsSaved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ComponentCard title={t("prefsTitle")} desc={t("prefsDesc")}>
      <div className="relative overflow-x-auto custom-scrollbar">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <th className="py-2.5 pe-3 text-start font-medium">{t("prefCols.type")}</th>
              <th className="px-3 py-2.5 text-center font-medium">{t("prefCols.inApp")}</th>
              <th className="py-2.5 ps-3 text-center font-medium">{t("prefCols.email")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {rows.map((p) => (
              <tr key={p.type}>
                <td className="py-3 pe-3">
                  <p className="font-medium text-gray-800 dark:text-white/90">{t(`types.${p.type}`)}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{t(`typeHelp.${p.type}`)}</p>
                </td>
                <td className="px-3 py-3 text-center">
                  <Switch aria-label={`${t(`types.${p.type}`)}: ${t("prefCols.inApp")}`} checked={p.inApp} disabled={p.locked} onCheckedChange={(v) => setEdits((e) => ({ ...e, [p.type]: { ...e[p.type], inApp: v } }))} />
                </td>
                <td className="py-3 ps-3 text-center">
                  <Switch aria-label={`${t(`types.${p.type}`)}: ${t("prefCols.email")}`} checked={p.email} onCheckedChange={(v) => setEdits((e) => ({ ...e, [p.type]: { ...e[p.type], email: v } }))} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 flex justify-end">
        <Button onClick={save} disabled={!dirty || saving}>
          {saving ? t("saving") : t("savePrefs")}
        </Button>
      </div>
    </ComponentCard>
  );
}
