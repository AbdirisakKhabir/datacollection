"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api-client";

interface StepUpDialogProps {
  open: boolean;
  onDone: (confirmed: boolean) => void;
}

/** "Confirm it's you": the password, valid for a few minutes (Phase 7 §3.4). */
export default function StepUpDialog({ open, onDone }: StepUpDialogProps) {
  const t = useTranslations("security.prompts");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      await api("/api/auth/step-up", { method: "POST", body: { password } });
      onDone(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
        if (!Object.keys(err.errors).length) setMessage(err.message);
      } else setMessage(t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{t("stepUpTitle")}</DialogTitle>
            <DialogDescription>{t("stepUpBody")}</DialogDescription>
          </DialogHeader>
          {message && (
            <Alert variant="destructive">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-gray-700 dark:text-gray-300">{t("password")}</span>
            <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus aria-invalid={Boolean(errors.password)} />
            {errors.password && <span className="text-xs text-red-600 dark:text-red-400">{errors.password[0]}</span>}
          </label>
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button type="button" variant="outline" onClick={() => onDone(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? t("confirming") : t("confirm")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
