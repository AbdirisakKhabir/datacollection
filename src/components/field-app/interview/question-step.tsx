"use client";

import { useState } from "react";
import QuestionField, { type QuestionLabels, type UploadedFile, type Uploader } from "@/components/surveys/web-form/question-field";
import type { LocalAnswer } from "@/field/db";
import { checkAnswer, type AnswerValue, type QuestionDef, type SurveyDefinition } from "@/shared/survey-engine";
import BigButton from "../big-button";
import { useField } from "../context";

interface QuestionStepProps {
  def: SurveyDefinition;
  q: QuestionDef;
  no: number;
  total: number;
  language: string;
  initial?: LocalAnswer;
  canGoBack: boolean;
  onBack: () => void;
  onAnswer: (answer: LocalAnswer) => void;
  /** Keeps a file on the phone for a File upload question. */
  upload?: Uploader;
  knownFiles?: Record<string, UploadedFile>;
}

const isEmpty = (v: AnswerValue | undefined) => v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/** One question per screen with the web form's controls (spec §4.3). */
export default function QuestionStep({ def, q, no, total, language, initial, canGoBack, onBack, onAnswer, upload, knownFiles }: QuestionStepProps) {
  const { t } = useField();
  const [value, setValue] = useState<AnswerValue | undefined>(initial?.status === "ANSWERED" ? (initial.value as AnswerValue) : undefined);
  const [other, setOther] = useState(initial?.other ?? "");
  const [error, setError] = useState<string | null>(null);
  const labels: QuestionLabels = {
    required: t("question.required"),
    yourAnswer: t("question.yourAnswer"),
    clearSelection: t("question.clearSelection"),
    otherPlaceholder: t("question.otherPlaceholder"),
    choose: t("question.choose"),
    addFile: t("question.addFile"),
    removeFile: t("question.removeFile"),
    uploading: t("question.uploading"),
    file: t("question.file"),
    fileHint: t("question.fileHint"),
    uploadUnavailable: t("question.uploadUnavailable"),
  };

  const next = () => {
    const check = checkAnswer(q, value);
    if (!check.ok) {
      setError(t(`errors.${check.error}`, check.params));
      return;
    }
    const now = new Date().toISOString();
    onAnswer(isEmpty(value) ? { status: "SKIPPED", answeredAt: now } : { status: "ANSWERED", value: check.value ?? value, other: other.trim() || undefined, answeredAt: now });
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-4">
      <div>
        <p className="text-sm font-medium text-gray-600">{t("interview.questionOf", { n: no })}</p>
        <div className="mt-1 h-2 rounded-full bg-gray-200" role="progressbar" aria-valuenow={no} aria-valuemin={1} aria-valuemax={total}>
          <div className="h-2 rounded-full bg-status-live" style={{ width: `${Math.min(100, (no / total) * 100)}%` }} />
        </div>
      </div>
      {(q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE" || q.type === "DROPDOWN") && <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900">{t("interview.readAloud")}</p>}
      <div className="[&_h3]:text-xl [&_button]:min-h-12 [&_button]:text-lg">
        <QuestionField
          def={def}
          q={q}
          language={language}
          value={value}
          error={error}
          sizeClass="text-xl"
          labels={labels}
          otherText={other}
          onOtherChange={setOther}
          upload={upload}
          knownFiles={knownFiles}
          onChange={(v) => {
            setValue(v);
            setError(null);
          }}
        />
      </div>
      <div className="grid grid-cols-2 gap-3 pb-6">
        <BigButton tone="secondary" disabled={!canGoBack} onClick={onBack}>
          {t("interview.back")}
        </BigButton>
        <BigButton onClick={next}>{t("interview.next")}</BigButton>
      </div>
    </div>
  );
}
