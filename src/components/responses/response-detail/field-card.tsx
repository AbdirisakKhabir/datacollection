"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import FieldMap from "@/components/field-work/map";
import { Link } from "@/i18n/navigation";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import type { FieldInfo } from "../types";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-5 gap-3 py-2 text-sm">
      <dt className="col-span-2 text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="col-span-3 break-words text-gray-800 dark:text-white/90">{children ?? "—"}</dd>
    </div>
  );
}

const coords = (p: { lat: number; lng: number; accuracyM: number | null } | null) => (p ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}${p.accuracyM != null ? ` (±${p.accuracyM} m)` : ""}` : null);

/** Field interview: agent, assignment, phone, locations and clock (spec §12.7). */
export default function FieldCard({ field }: { field: FieldInfo }) {
  const t = useTranslations("responses.field");
  const can = useCan();
  const points = [
    field.gpsStart && { id: "start", lat: field.gpsStart.lat, lng: field.gpsStart.lng, tone: "ok" as const, label: t("gpsStart") },
    field.gpsEnd && { id: "end", lat: field.gpsEnd.lat, lng: field.gpsEnd.lng, tone: "flagged" as const, label: t("gpsEnd") },
  ].filter((p) => p !== null);
  const offset = field.clockOffsetSec ?? 0;

  return (
    <ComponentCard title={t("title")}>
      <dl className="divide-y divide-gray-100 dark:divide-gray-800">
        <Item label={t("agent")}>{field.agent?.name}</Item>
        <Item label={t("assignment")}>
          {field.assignment ? (
            can("field_assignments.view") ? (
              <Link href={`/field-assignments/${field.assignment.id}`} className="text-brand-500 hover:text-brand-600 dark:text-brand-400">
                {field.assignment.areaName}
              </Link>
            ) : (
              field.assignment.areaName
            )
          ) : null}
        </Item>
        <Item label={t("device")}>{field.device ? `${field.device.name}${field.device.appVersion ? ` · v${field.device.appVersion}` : ""}` : null}</Item>
        <Item label={t("gpsStart")}>{coords(field.gpsStart) ?? t("noGps")}</Item>
        <Item label={t("gpsEnd")}>{coords(field.gpsEnd)}</Item>
        {field.stopReason && <Item label={t("stopReason")}>{field.stopReason}</Item>}
        <Item label={t("received")}>{field.receivedAt ? <DateTime value={field.receivedAt} /> : null}</Item>
        <Item label={t("clock")}>{Math.abs(offset) < 60 ? t("clockOk") : t(offset > 0 ? "clockAhead" : "clockBehind", { minutes: Math.round(Math.abs(offset) / 60) })}</Item>
      </dl>
      {points.length > 0 && (
        <div className="mt-3">
          <FieldMap points={points} areas={field.assignment?.area ? [{ id: "area", ...field.assignment.area, label: field.assignment.areaName }] : []} height="14rem" />
        </div>
      )}
    </ComponentCard>
  );
}
