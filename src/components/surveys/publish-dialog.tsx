"use client";

import { DateTime } from "@/components/common/date-time";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { AlertTriangleIcon, CheckCircleIcon, OctagonAlertIcon } from "@/icons";
import { ApiError, api } from "@/lib/api-client";
import type { Issue } from "@/server/survey-engine";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { SurveySummary } from "./common/types";
import { useIssueText } from "./common/use-issue-text";

interface PublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  survey: SurveySummary;
  questionCount: number;
  /** Saves pending builder changes first; false = don't continue. */
  beforeValidate?: () => Promise<boolean>;
}

type Issues = { errors: Issue[]; warnings: Issue[] };

export default function PublishDialog({ open, onOpenChange, survey, questionCount, beforeValidate }: PublishDialogProps) {
  const t = useTranslations("surveys");
  const toast = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const issueText = useIssueText();
  const [issues, setIssues] = useState<Issues | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const needsNote = Boolean(survey.currentVersion && survey.draft);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setIssues(null);
    setNoteError(null);
    (async () => {
      if (beforeValidate && !(await beforeValidate())) {
        onOpenChange(false);
        return;
      }
      const res = await api<Issues>(`/api/surveys/${survey.id}/validate`, { method: "POST" }).catch(() => ({ errors: [], warnings: [] }));
      if (!cancelled) setIssues(res);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, survey.id, beforeValidate, onOpenChange]);

  const publish = async () => {
    if (needsNote && !note.trim()) {
      setNoteError(t("publishDialog.changeNote"));
      return;
    }
    setPublishing(true);
    try {
      const res = await api<{ versionNo: number }>(`/api/surveys/${survey.id}/publish`, {
        method: "POST",
        body: { changeNote: note.trim() || null },
      });
      toast.success(t("toasts.published", { n: res.versionNo }));
      queryClient.invalidateQueries({ queryKey: ["surveys"] });
      onOpenChange(false);
      router.push(`/surveys/${survey.id}`);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        const found = e.body.issues as Issues | undefined;
        if (e.errors.changeNote) setNoteError(e.errors.changeNote[0]);
        else if (found) setIssues(found);
        else toast.error(e.message);
      } else {
        toast.error(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setPublishing(false);
    }
  };

  const blocked = Boolean(issues?.errors.length);
  const list = (items: Issue[], kind: "error" | "warning") => (
    <ul className="max-h-48 space-y-1 overflow-y-auto custom-scrollbar">
      {items.map((i, k) => (
        <li key={k} className="flex items-start gap-2 text-sm">
          {kind === "error" ? <OctagonAlertIcon className="mt-0.5 size-4 shrink-0 text-red-500" /> : <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />}
          <span className="text-gray-700 dark:text-gray-300">
            {i.questionKey && <span className="font-mono text-xs text-gray-500">{i.questionKey} · </span>}
            {issueText(i)}
          </span>
        </li>
      ))}
    </ul>
  );

  const summary: [string, React.ReactNode][] = [
    [t("publishDialog.channels"), survey.channels.map((c) => t(`channels.${c}`)).join(", ") || "—"],
    [t("publishDialog.questions"), questionCount],
    [
      t("publishDialog.schedule"),
      <>
        {survey.startAt ? <DateTime value={survey.startAt} /> : t("startOnPublish")} → {survey.endAt ? <DateTime value={survey.endAt} /> : t("noEnd")}
      </>,
    ],
    [t("publishDialog.regions"), survey.regionTarget === "ALL" ? t("overview.allRegions") : survey.regions.map((r) => r.name).join(", ")],
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("publishDialog.title")}</DialogTitle>
        </DialogHeader>
        {!issues ? (
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <Spinner /> {t("publishDialog.checking")}
          </p>
        ) : (
          <div className="space-y-4">
            {blocked ? (
              <div className="space-y-2 rounded-xl bg-red-50 p-3 dark:bg-red-500/10">
                <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("publishDialog.blocked")}</p>
                {list(issues.errors, "error")}
              </div>
            ) : issues.warnings.length ? (
              <div className="space-y-2 rounded-xl bg-amber-50 p-3 dark:bg-amber-500/10">
                <p className="text-sm font-medium text-amber-800 dark:text-amber-300">{t("publishDialog.warningsOnly")}</p>
                {list(issues.warnings, "warning")}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400">
                <CheckCircleIcon className="size-5" /> {t("publishDialog.ready")}
              </p>
            )}

            <dl className="grid grid-cols-3 gap-x-3 gap-y-2 rounded-xl border border-gray-200 p-3 text-sm dark:border-gray-800">
              {summary.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-gray-500 dark:text-gray-400">{k}</dt>
                  <dd className="col-span-2 text-gray-800 dark:text-white/90">{v}</dd>
                </div>
              ))}
            </dl>

            {needsNote && !blocked && (
              <Field data-invalid={Boolean(noteError)}>
                <FieldLabel htmlFor="change-note">{t("publishDialog.changeNote")} <span className="text-red-500">*</span></FieldLabel>
                <Textarea id="change-note" rows={2} maxLength={255} value={note} placeholder={t("publishDialog.changeNotePlaceholder")} onChange={(e) => setNote(e.target.value)} />
                <FieldError>{noteError}</FieldError>
              </Field>
            )}
          </div>
        )}
        <DialogFooter className="mx-0 mb-0 p-0 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("newForm.cancel")}
          </Button>
          <Button disabled={!issues || blocked || publishing} onClick={publish}>
            {publishing ? t("publishDialog.publishing") : issues?.warnings.length ? t("publishDialog.publishAnyway") : t("publishDialog.publish")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
