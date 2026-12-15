"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useTranslations } from "next-intl";

interface SaveBarProps {
  saving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

/** Sticky bar shown while the matrix has unsaved changes. */
export default function SaveBar({ saving, onDiscard, onSave }: SaveBarProps) {
  const t = useTranslations("roles.matrix");
  return (
    <div
      role="region"
      aria-live="polite"
      className="sticky bottom-4 z-40 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-900"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-white/90">
        <span className="size-2 rounded-full bg-amber-500" aria-hidden />
        {t("unsaved")}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="outline" onClick={onDiscard} disabled={saving}>
          {t("discard")}
        </Button>
        <Button onClick={onSave} disabled={saving}>
          {saving && <Spinner className="size-4" />}
          {saving ? t("saving") : t("save")}
        </Button>
      </div>
    </div>
  );
}
