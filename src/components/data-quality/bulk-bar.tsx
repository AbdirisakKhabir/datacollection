"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface BulkBarProps {
  count: number;
  busy: boolean;
  onDecide: (decision: "approve" | "reject", reason: string) => void;
  onClear: () => void;
}

/** Shown while responses are selected: approve or reject them together. */
export default function BulkBar({ count, busy, onDecide, onClear }: BulkBarProps) {
  const t = useTranslations("dataQuality.bulk");
  const [reason, setReason] = useState("");
  if (count === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 bg-brand-50 px-4 py-3 sm:px-6 dark:border-gray-800 dark:bg-brand-500/5">
      <span className="text-sm font-medium text-gray-800 dark:text-white/90">{t("selected", { count })}</span>
      <Input value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} aria-label={t("reason")} className="h-9 w-full sm:w-64" />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onDecide("approve", reason)}>
        {t("approve")}
      </Button>
      <Button size="sm" variant="destructive" disabled={busy} onClick={() => onDecide("reject", reason)}>
        {t("reject")}
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear}>
        {t("clear")}
      </Button>
    </div>
  );
}
