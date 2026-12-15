"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CheckIcon, CopyIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface TempPasswordDialogProps {
  password: string | null;
  userName: string;
  onClose: () => void;
}

/** Shows a temporary password once, with a Copy button. */
export default function TempPasswordDialog({ password, userName, onClose }: TempPasswordDialogProps) {
  const t = useTranslations("users.tempPassword");
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!password) return;
    await navigator.clipboard.writeText(password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog
      open={Boolean(password)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      disablePointerDismissal
    >
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("intro", { name: userName })}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/3">
          <code className="flex-1 font-mono text-lg tracking-wider break-all text-gray-800 select-all dark:text-white/90">
            {password}
          </code>
          <Button variant="outline" size="sm" onClick={copy}>
            {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
            {copied ? t("copied") : t("copy")}
          </Button>
        </div>
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
          {t("note")}
        </p>
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button onClick={onClose}>{t("done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
