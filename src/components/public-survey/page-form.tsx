"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import QuestionField, { type QuestionLabels } from "@/components/surveys/web-form/question-field";
import { QUESTION_SIZE } from "@/components/surveys/survey-fonts";
import { ChevronLeftIcon } from "@/icons";
import { pt, type PublicMessages } from "@/lib/public-messages";
import { checkAnswer, walkPage, type AnswerValue, type Answers, type RespondentContext } from "@/server/survey-engine";
import { publicUpload } from "./api";
import SurveyHeader from "./survey-header";
import type { PageStep } from "./types";

interface PageFormProps {
  token: string;
  step: PageStep;
  m: PublicMessages;
  title: string;
  intro: string | null;
  busy: boolean;
  serverErrors: Record<string, string>;
  onSubmit: (values: Record<string, AnswerValue | null>, otherTexts: Record<string, string>) => void;
  onBack: () => void;
}

const isEmpty = (v: AnswerValue | undefined) => v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * One page of questions. Logic and display conditions run live in the
 * browser (same engine as the server), but the server checks everything
 * again when the page is sent.
 */
export default function PageForm({ token, step, m, title, intro, busy, serverErrors, onSubmit, onBack }: PageFormProps) {
  const def = step.definition;
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(step.previous);
  const [others, setOthers] = useState<Record<string, string>>(step.previousOther);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const errors = { ...serverErrors, ...localErrors };

  const resp: RespondentContext = useMemo(
    () => ({ language: step.language, channel: "WEB", region: step.respondent.region, customerType: step.respondent.customerType }),
    [step],
  );
  const working: Answers = { ...step.priorAnswers, ...answers };
  const walk = walkPage(def, working, resp, step.startKey);
  const isLast = walk.exit.type === "end";
  const byKey = new Map(def.questions.map((q) => [q.key, q]));
  const showRequired = walk.visible.some((k) => byKey.get(k)?.isRequired);
  const size = QUESTION_SIZE[def.style?.textSize ?? "md"];
  const labels: QuestionLabels = {
    required: m.required,
    yourAnswer: m.yourAnswer,
    clearSelection: m.clearSelection,
    otherPlaceholder: m.otherPlaceholder,
    choose: m.choose,
    addFile: m.addFile,
    removeFile: m.removeFile,
    uploading: m.uploading,
    file: m.file,
    fileHint: m.fileHint,
    uploadUnavailable: m.uploadUnavailable,
  };
  const upload = (questionKey: string) => async (file: File) => {
    const res = await publicUpload(token, questionKey, file);
    if (!res.ok || !res.data) throw new Error(res.message || m.uploadFailed);
    return res.data;
  };

  const submit = () => {
    const found: Record<string, string> = {};
    for (const key of walk.visible) {
      const check = checkAnswer(byKey.get(key)!, answers[key]);
      if (!check.ok) found[key] = pt(m, `errors.${check.error}`, check.params ?? {});
    }
    setLocalErrors(found);
    const first = walk.visible.find((k) => found[k]);
    if (first) {
      document.getElementById(`card-${first}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const values: Record<string, AnswerValue | null> = {};
    const otherTexts: Record<string, string> = {};
    for (const key of walk.visible) {
      values[key] = isEmpty(answers[key]) ? null : answers[key];
      if (others[key]?.trim()) otherTexts[key] = others[key].trim();
    }
    onSubmit(values, otherTexts);
  };

  return (
    <>
      <SurveyHeader title={step.page === 0 ? title : null} intro={step.page === 0 && !step.canGoBack ? intro : null}>
        {step.isTest && <p className="rounded-md bg-status-paused/30 px-3 py-1.5 text-xs font-medium text-gray-800">{m.testMode}</p>}
        {step.pageCount > 1 && (
          <div>
            <p className="mb-1 text-xs text-gray-500">{pt(m, "pageOf", { n: step.page + 1, total: step.pageCount })}</p>
            <div className="h-1.5 rounded-full bg-gray-100" role="progressbar" aria-valuenow={step.page + 1} aria-valuemin={1} aria-valuemax={step.pageCount}>
              <div className="h-1.5 rounded-full bg-status-live transition-all" style={{ width: `${((step.page + 1) / step.pageCount) * 100}%` }} />
            </div>
          </div>
        )}
        {showRequired && <p className="text-xs text-red-600">{m.requiredNote}</p>}
      </SurveyHeader>

      {walk.visible.map((key) => {
        const q = byKey.get(key)!;
        return (
          <QuestionField
            key={key}
            def={def}
            q={q}
            language={step.language}
            value={answers[key]}
            error={errors[key] || null}
            sizeClass={size}
            labels={labels}
            otherText={others[key]}
            upload={q.type === "FILE_UPLOAD" ? upload(key) : undefined}
            onOtherChange={(text) => setOthers((o) => ({ ...o, [key]: text }))}
            onChange={(v) => {
              setAnswers((a) => {
                const copy = { ...a };
                if (v === undefined) delete copy[key];
                else copy[key] = v;
                return copy;
              });
              if (localErrors[key]) setLocalErrors((e) => ({ ...e, [key]: "" }));
            }}
          />
        );
      })}

      <div className="flex items-center justify-between gap-3 pt-2 pb-6">
        <div>
          {step.canGoBack && (
            <Button variant="outline" size="lg" onClick={onBack} disabled={busy} className="bg-white">
              <ChevronLeftIcon className="size-4 rtl:rotate-180" />
              {m.back}
            </Button>
          )}
        </div>
        <Button variant="survey" size="lg" onClick={submit} disabled={busy} className="min-w-28 px-6">
          {busy && <Spinner className="size-4" />}
          {busy ? m.sending : isLast ? m.submit : m.next}
        </Button>
      </div>
    </>
  );
}
