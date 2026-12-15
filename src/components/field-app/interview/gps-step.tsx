"use client";

import { useEffect, useRef, useState } from "react";
import type { FieldAssignmentLocal, GpsPoint } from "@/field/db";
import { captureLocation, type GpsResult } from "@/field/gps";
import { checkArea, formatDistance } from "@/shared/geo";
import BigButton from "../big-button";
import { useField } from "../context";
import Screen from "../screen";

interface GpsStepProps {
  assignment: FieldAssignmentLocal;
  /** Start: area check and the "no signal" choices; end: just record. */
  phase: "start" | "end";
  onDone: (point: GpsPoint | null, extra: { noGpsReason?: string; outsideAreaM?: number }) => void;
  onCancel: () => void;
}

/** "Getting location…" with the accuracy; continues at 50 m or after 30 s (spec §10). */
export default function GpsStep({ assignment, phase, onDone, onCancel }: GpsStepProps) {
  const { t } = useField();
  const [progress, setProgress] = useState<{ accuracy: number | null; left: number }>({ accuracy: null, left: 30 });
  const [result, setResult] = useState<GpsResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const handled = useRef(false);

  useEffect(() => {
    if (assignment.gpsMode === "OFF") {
      onDone(null, {});
      return;
    }
    let cancelled = false;
    handled.current = false;
    captureLocation((accuracy, left) => !cancelled && setProgress({ accuracy, left })).then((r) => {
      if (cancelled) return;
      setResult(r);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (!result || handled.current) return;
    const point = result.point;
    if (point && phase === "start" && assignment.area) {
      const check = checkArea(point, assignment.area, assignment.area.radiusM);
      if (!check.inside) return; // ask first (below)
    }
    if (point || phase === "end" || assignment.gpsMode === "OPTIONAL") {
      handled.current = true;
      onDone(point, {});
    }
  }, [result, phase, assignment, onDone]);

  if (!result) {
    return (
      <Screen title={phase === "start" ? t("gps.getting") : t("gps.endTitle")} className="py-10 text-center">
        <div className="mx-auto size-16 animate-spin rounded-full border-4 border-gray-200 border-t-status-live" aria-hidden />
        <p className="text-lg text-gray-800">{progress.accuracy != null ? t("gps.accuracy", { meters: progress.accuracy }) : t("gps.getting")}</p>
        <p className="text-base text-gray-600">{t("gps.secondsLeft", { seconds: progress.left })}</p>
      </Screen>
    );
  }

  if (result.point && phase === "start" && assignment.area) {
    const check = checkArea(result.point, assignment.area, assignment.area.radiusM);
    if (!check.inside) {
      return (
        <Screen className="py-8">
          <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-lg font-medium text-amber-900">
            {t("gps.outside", { distance: formatDistance(check.outsideByM) })}
          </p>
          <BigButton onClick={() => onDone(result.point, { outsideAreaM: Math.round(check.outsideByM) })}>{t("gps.continue")}</BigButton>
          <BigButton tone="secondary" onClick={onCancel}>
            {t("gps.cancel")}
          </BigButton>
        </Screen>
      );
    }
  }

  // Required and nothing found (or permission denied).
  return (
    <Screen className="py-8">
      <p role="alert" className="rounded-2xl bg-red-50 p-4 text-lg text-red-900">
        {result.error === "denied" ? t("gps.denied") : t("gps.noSignal")}
      </p>
      <BigButton onClick={() => setAttempt((x) => x + 1)}>{t("gps.tryAgain")}</BigButton>
      {result.error !== "denied" && (
        <BigButton tone="secondary" onClick={() => onDone(null, { noGpsReason: "No GPS signal" })}>
          {t("gps.continueWithout")}
        </BigButton>
      )}
      <BigButton tone="secondary" onClick={onCancel}>
        {t("gps.cancel")}
      </BigButton>
    </Screen>
  );
}
