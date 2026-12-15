"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";

/** Sends a test email to the signed-in user. */
export default function EmailTest({ email, disabled }: { email: string; disabled: boolean }) {
  const t = useTranslations("settings.email");
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-gray-50 p-4 dark:bg-white/3">
      <p className="flex-1 text-sm text-gray-600 dark:text-gray-400">{t("testHint", { email })}</p>
      <Button
        variant="outline"
        disabled={disabled || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api("/api/settings/email/test", { method: "POST" });
            toast.success(t("testSent", { email }));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {t("sendTest")}
      </Button>
    </div>
  );
}
