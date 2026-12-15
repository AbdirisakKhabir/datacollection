"use client";

import { useState } from "react";
import { getMeta, setMeta } from "@/field/db";
import { setPinKey } from "@/field/crypto";
import type { T } from "@/field/i18n";
import { useAppSettings } from "@/field/app-settings";
import { checkPin, hashPin, type PinHash } from "@/field/pin";
import PinPad from "./pin-pad";

/**
 * Set (or change) the PIN (length from Settings › Field app, 4–6 by default).
 * Changing it asks for the current PIN first: it opens the data key, which
 * is then protected with the new PIN (Phase 7 §5.3).
 */
export default function SetPin({ t, onDone, requireCurrent = false }: { t: T; onDone: () => void; requireCurrent?: boolean }) {
  const [current, setCurrent] = useState<string | null>(requireCurrent ? null : "");
  const [first, setFirst] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rules = useAppSettings();

  const submit = async () => {
    if (current === null) {
      const stored = await getMeta<PinHash>("pin");
      if (!stored || !(await checkPin(value, stored))) {
        setError(t("pin.wrongCurrent"));
        setValue("");
        return;
      }
      setCurrent(value);
      setError(null);
      setValue("");
      return;
    }
    if (first === null) {
      setFirst(value);
      setValue("");
      return;
    }
    if (value !== first) {
      setError(t("pin.mismatch"));
      setFirst(null);
      setValue("");
      return;
    }
    try {
      await setPinKey(value, current || undefined);
    } catch {
      // The key isn't open (e.g. the app was closed after login): log in again first.
      await setMeta("needsLogin", true);
      onDone();
      return;
    }
    await setMeta("pin", await hashPin(value));
    await setMeta("pinFailures", 0);
    onDone();
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-8">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900">{current === null ? t("pin.currentTitle") : first === null ? t("pin.setTitle") : t("pin.confirm")}</h1>
        <p className="mt-2 text-base text-gray-700">{t("pin.setHint", { min: rules.pinMin, max: rules.pinMax })}</p>
        {error && <p role="alert" className="mt-2 text-base text-red-700">{error}</p>}
      </div>
      <PinPad t={t} value={value} onChange={setValue} onSubmit={submit} min={rules.pinMin} max={rules.pinMax} />
    </main>
  );
}
