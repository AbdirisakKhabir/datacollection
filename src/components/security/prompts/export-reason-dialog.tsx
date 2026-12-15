"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface ExportReasonDialogProps {
  open: boolean;
  rows: number;
  onDone: (reason: string | null) => void;
}

/** Very large exports need a reason, saved in the activity log (Phase 7 §9.2). */
export default function ExportReasonDialog({ open, rows, onDone }: ExportReasonDialogProps) {
  const t = useTranslations("security.prompts");
  const [reason, setReason] = useState("");

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("reasonTitle")}</DialogTitle>
          <DialogDescription>{t("reasonBody", { rows: rows.toLocaleString() })}</DialogDescription>
        </DialogHeader>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} placeholder={t("reasonPlaceholder")} autoFocus />
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button variant="outline" onClick={() => onDone(null)}>
            {t("cancel")}
          </Button>
          <Button disabled={reason.trim().length < 5} onClick={() => onDone(reason.trim())}>
            {t("continueExport")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
