"use client";

import { cn } from "@/utils";
import type { T } from "@/field/i18n";

interface PinPadProps {
  t: T;
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  max?: number;
  min?: number;
}

/** Big number keys for the PIN (no keyboard needed). */
export default function PinPad({ t, value, onChange, onSubmit, max = 6, min = 4 }: PinPadProps) {
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"];
  return (
    <div className="space-y-6">
      <div className="flex justify-center gap-3" aria-label={`${value.length} digits`}>
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cn("size-4 rounded-full border-2", i < value.length ? "border-status-live bg-status-live" : "border-gray-300", i >= min && i >= value.length && "opacity-40")} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            disabled={(k === "ok" && value.length < min) || (k === "del" && !value)}
            onClick={() => (k === "del" ? onChange(value.slice(0, -1)) : k === "ok" ? onSubmit() : value.length < max && onChange(value + k))}
            className={cn("min-h-16 rounded-2xl text-2xl font-semibold disabled:opacity-40", k === "ok" ? "bg-status-live text-white" : "bg-gray-100 text-gray-900 active:bg-gray-200")}
            aria-label={k === "del" ? t("pin.delete") : k === "ok" ? t("pin.ok") : k}
          >
            {k === "del" ? "⌫" : k === "ok" ? t("pin.ok") : k}
          </button>
        ))}
      </div>
    </div>
  );
}
