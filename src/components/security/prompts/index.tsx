"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { registerSecurityPrompts } from "@/lib/security-prompts";
import ExportApprovalDialog from "./export-approval-dialog";
import ExportReasonDialog from "./export-reason-dialog";
import StepUpDialog from "./step-up-dialog";

type Pending<T> = { resolve: (v: T) => void } | null;

/**
 * The dialogs behind lib/security-prompts (Phase 7 §3.4, §9.2): confirm
 * the password for risky actions, give a reason for a very large export,
 * or ask a second person to approve an export with phone numbers.
 */
export default function SecurityPrompts() {
  const t = useTranslations("security.prompts");
  const [stepUp, setStepUp] = useState<Pending<boolean>>(null);
  const [reason, setReason] = useState<(Pending<string | null> & { rows: number }) | null>(null);
  const [approval, setApproval] = useState<(Pending<boolean> & { kind: string; surveyId: string | null }) | null>(null);
  // A new key per opening gives each dialog fresh, empty fields.
  const [round, setRound] = useState(0);
  useEffect(() => {
    registerSecurityPrompts({
      stepUp: () => new Promise((resolve) => (setRound((n) => n + 1), setStepUp({ resolve }))),
      exportReason: (rows) => new Promise((resolve) => (setRound((n) => n + 1), setReason({ resolve, rows }))),
      exportApproval: (info) => new Promise((resolve) => (setRound((n) => n + 1), setApproval({ resolve, ...info }))),
    });
    return () => registerSecurityPrompts(null);
  }, []);

  return (
    <>
      <StepUpDialog
        key={`s${round}`}
        open={Boolean(stepUp)}
        onDone={(ok) => {
          stepUp?.resolve(ok);
          setStepUp(null);
        }}
      />
      <ExportReasonDialog
        key={`r${round}`}
        open={Boolean(reason)}
        rows={reason?.rows ?? 0}
        onDone={(value) => {
          reason?.resolve(value);
          setReason(null);
        }}
      />
      <ExportApprovalDialog
        key={`a${round}`}
        open={Boolean(approval)}
        kind={approval?.kind ?? ""}
        surveyId={approval?.surveyId ?? null}
        title={t("approvalTitle")}
        onDone={(sent) => {
          approval?.resolve(sent);
          setApproval(null);
        }}
      />
    </>
  );
}
