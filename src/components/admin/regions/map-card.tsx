"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import RegionMap from "@/components/common/region-map";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { FeatureCollection } from "geojson";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { MapStatus } from "./types";

interface MapCardProps {
  geo: FeatureCollection | null;
  status: MapStatus | null;
  names: Record<string, string>;
  canUpdate: boolean;
  onChanged: () => void;
}

/** Upload / preview / remove the region map (GeoJSON with a `code` per region). */
export default function MapCard({ geo, status, names, canUpdate, onChanged }: MapCardProps) {
  const t = useTranslations("regions.map");
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<MapStatus | null>(status);
  const [confirm, setConfirm] = useState(false);

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/regions/map", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.errors?.file?.[0] ?? body?.message ?? t("failed"));
      setCheck(body.data);
      toast.success(t("uploaded", { matched: body.data.matched.length, total: body.data.total }));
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
      await api("/api/regions/map", { method: "DELETE" });
      setCheck(null);
      setConfirm(false);
      toast.success(t("removed"));
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      <div className="space-y-4">
        {check && (
          <div className="space-y-1 text-sm">
            <p className={check.missing.length ? "font-medium text-amber-700 dark:text-amber-400" : "font-medium text-green-700 dark:text-green-400"}>{t("matched", { matched: check.matched.length, total: check.total })}</p>
            {check.missing.map((n) => (
              <p key={n} className="text-amber-700 dark:text-amber-400">
                {t("notFound", { name: n })}
              </p>
            ))}
            {!!check.unknownCodes?.length && <p className="text-gray-500 dark:text-gray-400">{t("unknownCodes", { codes: check.unknownCodes.join(", ") })}</p>}
          </div>
        )}
        {geo ? (
          <RegionMap geo={geo} names={names} height="18rem" />
        ) : (
          <p className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">{t("none")}</p>
        )}
        {canUpdate && (
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept=".geojson,.json,application/geo+json,application/json" className="hidden" aria-label={t("upload")} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
              {geo ? t("replace") : t("upload")}
            </Button>
            {geo && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirm(true)}>
                {t("remove")}
              </Button>
            )}
          </div>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("hint")}</p>
      </div>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={t("removeTitle")} description={t("removeBody")} confirmLabel={t("remove")} destructive pending={busy} onConfirm={remove} />
    </ComponentCard>
  );
}
