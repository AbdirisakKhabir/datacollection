"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api-client";

interface ExportApprovalDialogProps {
  open: boolean;
  kind: string;
  surveyId: string | null;
  title: string;
  onDone: (sent: boolean) => void;
}

/** Exports with phone numbers may need a second person's approval (Phase 7 §9.2). */
export default function ExportApprovalDialog({ open, kind, surveyId, title, onDone }: ExportApprovalDialogProps) {
  const t = useTranslations("security.prompts");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/security/export-approvals", { method: "POST", body: { kind, surveyId, reason: reason.trim() } });
      onDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone(false)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t("approvalBody")}</DialogDescription>
        </DialogHeader>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} rows={3} placeholder={t("reasonPlaceholder")} autoFocus />
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button variant="outline" onClick={() => onDone(false)}>
            {t("cancel")}
          </Button>
          <Button disabled={busy || reason.trim().length < 5} onClick={send}>
            {t("requestApproval")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
