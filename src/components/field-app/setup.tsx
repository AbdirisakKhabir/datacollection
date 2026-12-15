"use client";

import { useState } from "react";
import { setMeta } from "@/field/db";
import { captureLocation } from "@/field/gps";
import type { T } from "@/field/i18n";
import BigButton from "./big-button";
import Screen from "./screen";

/** After the first login: location permission and persistent storage (spec §4.1). */
export default function Setup({ t, onDone }: { t: T; onDone: () => void }) {
  const [location, setLocation] = useState<"idle" | "granted" | "denied">("idle");
  const [storage, setStorage] = useState<boolean | null>(null);

  return (
    <Screen title={t("setup.title")} className="py-8">
      <div className="space-y-3 rounded-2xl border-2 border-gray-200 p-4">
        <p className="text-lg font-semibold text-gray-900">{t("setup.location")}</p>
        <p className="text-base text-gray-700">{t("setup.locationHint")}</p>
        {location === "idle" ? (
          <BigButton tone="secondary" onClick={async () => setLocation((await captureLocation(undefined, 8000)).error === "denied" ? "denied" : "granted")}>
            {t("setup.location")}
          </BigButton>
        ) : (
          <p className={location === "granted" ? "font-semibold text-status-live" : "text-red-700"}>{location === "granted" ? t("setup.granted") : t("setup.denied")}</p>
        )}
      </div>
      <div className="space-y-3 rounded-2xl border-2 border-gray-200 p-4">
        <p className="text-lg font-semibold text-gray-900">{t("setup.storage")}</p>
        <p className="text-base text-gray-700">{t("setup.storageHint")}</p>
        {storage === null ? (
          <BigButton tone="secondary" onClick={async () => setStorage((await navigator.storage?.persist?.()) ?? false)}>
            {t("setup.storage")}
          </BigButton>
        ) : (
          <p className="font-semibold text-status-live">{t("setup.granted")}</p>
        )}
      </div>
      <BigButton
        onClick={async () => {
          await setMeta("setupDone", true);
          onDone();
        }}
      >
        {t("setup.done")}
      </BigButton>
    </Screen>
  );
}
