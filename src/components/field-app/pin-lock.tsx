"use client";

import { useState } from "react";
import { getMeta, setMeta } from "@/field/db";
import type { T } from "@/field/i18n";
import { checkPin, MAX_PIN_FAILURES, type PinHash } from "@/field/pin";
import { forgetPinKey, unlockWithPin } from "@/field/crypto";
import PinPad from "./pin-pad";

/** Opens the app offline. 5 wrong PINs → a full online login is needed (interviews stay). */
export default function PinLock({ t, name, onUnlock, onLoginAgain }: { t: T; name: string; onUnlock: () => void; onLoginAgain: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const stored = await getMeta<PinHash>("pin");
    // The PIN also opens the data key (Phase 7 §5.3).
    if (stored && (await checkPin(value, stored)) && (await unlockWithPin(value))) {
      await setMeta("pinFailures", 0);
      onUnlock();
      return;
    }
    const failures = ((await getMeta<number>("pinFailures")) ?? 0) + 1;
    await setMeta("pinFailures", failures);
    setValue("");
    if (failures >= MAX_PIN_FAILURES) {
      await setMeta("needsLogin", true);
      await setMeta("pin", null);
      // The PIN copy of the key goes too; an online login opens the data again.
      await forgetPinKey();
      onLoginAgain();
      return;
    }
    setError(t("pin.wrong", { left: MAX_PIN_FAILURES - failures }));
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-8">
      <div className="text-center">
        <p className="text-base text-gray-600">{name}</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">{t("pin.enterTitle")}</h1>
        {error && <p role="alert" className="mt-2 text-base text-red-700">{error}</p>}
      </div>
      <PinPad t={t} value={value} onChange={setValue} onSubmit={submit} min={4} max={8} />
      <button type="button" className="text-base font-medium text-gray-700 underline" onClick={async () => {
        // Forgot the PIN: log in online, then choose a new PIN. Unsent interviews stay.
        await setMeta("needsLogin", true);
        await setMeta("pin", null);
        await forgetPinKey();
        onLoginAgain();
      }}>
        {t("pin.forgot")}
      </button>
    </main>
  );
}
