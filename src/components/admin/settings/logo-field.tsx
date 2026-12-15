"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

/** Upload / remove the organisation logo (PNG or SVG, max 500 KB). */
export default function LogoField({ url, disabled, isCustom, onChanged }: { url: string; disabled: boolean; isCustom: boolean; onChanged: () => void }) {
  const t = useTranslations("settings.logo");
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(url);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/settings/logo", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, body?.errors?.file?.[0] ?? body?.message ?? t("failed"));
      setPreview(body.data.url);
      toast.success(t("uploaded"));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await api<{ data: { url: string } }>("/api/settings/logo", { method: "DELETE" });
      setPreview(res.data.url);
      toast.success(t("removed"));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-20 w-48 items-center justify-center rounded-xl border border-gray-200 bg-white p-2 dark:border-gray-700">
        {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file served by our own API */}
        <img src={preview} alt={t("alt")} className="max-h-full max-w-full object-contain" />
      </div>
      {!disabled && (
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/png,image/svg+xml" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} aria-label={t("upload")} />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {t("upload")}
          </Button>
          {isCustom && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={remove}>
              {t("remove")}
            </Button>
          )}
        </div>
      )}
      <p className="w-full text-xs text-gray-500 dark:text-gray-400">{t("hint")}</p>
    </div>
  );
}
