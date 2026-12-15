"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface ReasonDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/** Every emergency switch and action asks for a reason (saved in the log). */
export default function ReasonDialog({ open, title, description, confirmLabel, danger, busy, onCancel, onConfirm }: ReasonDialogProps) {
  const t = useTranslations("security.center.emergency");
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-gray-700 dark:text-gray-300">{t("reason")}</span>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} placeholder={t("reasonPlaceholder")} autoFocus />
        </label>
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button variant="outline" onClick={onCancel}>{t("cancel")}</Button>
          <Button variant={danger ? "destructive" : "default"} disabled={busy || reason.trim().length < 3} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
