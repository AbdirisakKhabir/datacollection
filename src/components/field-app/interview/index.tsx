"use client";

import { decryptInterview } from "@/field/crypto";
import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useState } from "react";
import FormattedText from "@/components/surveys/formatted-text";
import { fieldDb, type InterviewLocal, type LocalAnswer } from "@/field/db";
import { engineAnswers, finishInterview, newInterview, respondentOf, saveInterview } from "@/field/interviews";
import { firstKey, nextQuestion } from "@/shared/survey-engine";
import BigButton from "../big-button";
import { useField } from "../context";
import Screen from "../screen";
import DetailsStep from "./details-step";
import GpsStep from "./gps-step";
import { FieldFileError, localFiles, saveLocalFile } from "@/field/files";
import QuestionStep from "./question-step";
import SummaryStep from "./summary-step";


/** One interview, saved to the phone after every step (spec §4.3). */
export default function Interview({ id }: { id: string }) {
  const { t, go, sync, setInterviewOpen } = useField();
  // Decrypted in memory only (Phase 7 §5.3).
  const interview = useLiveQuery(() => fieldDb().interviews.get(id).then(decryptInterview), [id]);
  const assignment = useLiveQuery(async () => (interview ? fieldDb().assignments.get(interview.assignmentId) : undefined), [interview?.assignmentId]);
  const survey = useLiveQuery(async () => (interview ? fieldDb().surveys.get(interview.versionId) : undefined), [interview?.versionId]);
  const region = useLiveQuery(async () => (interview ? fieldDb().regions.get(interview.respondent.regionId) : undefined), [interview?.respondent.regionId]);
  const [menu, setMenu] = useState<"closed" | "open" | "stop">("closed");
  const files = useLiveQuery(() => localFiles(id), [id]);

  useEffect(() => {
    setInterviewOpen(true);
    return () => setInterviewOpen(false);
  }, [setInterviewOpen]);

  const save = useCallback((patch: Partial<InterviewLocal>) => (interview ? saveInterview({ ...interview, ...patch }) : Promise.resolve(undefined)), [interview]);

  if (!interview || !assignment || !survey) return <Screen><p className="text-base text-gray-600">{t("loading")}</p></Screen>;

  const def = survey.definition;
  const resp = respondentOf(interview, region?.code);
  const consentText = def.texts[interview.language]?.consent || def.texts[def.defaultLanguage]?.consent || null;
  const asksDetails = survey.settings.askCustomerType !== "OFF" || survey.settings.askPhone !== "OFF";
  const firstQuestionStep = (i: InterviewLocal) => {
    const key = firstKey(def, respondentOf(i, region?.code));
    return key ? `q:${key}` : "summary";
  };
  // Surveys have one language. An interview saved by an older app version on its
  // language step simply goes on to the next one.
  const afterGps = consentText ? "consent" : asksDetails ? "details" : firstQuestionStep(interview);
  const step = interview.step === "language" ? afterGps : interview.step;

  const end = async (outcome: "REFUSED" | "STOPPED", stopReason?: string) => {
    await finishInterview(interview, outcome, def, resp, { stopReason });
    setMenu("closed");
    sync();
  };

  /* ------------------------------ steps ------------------------------ */

  if (step === "gps" || step === "gpsEnd") {
    return (
      <GpsStep
        key={step}
        assignment={assignment}
        phase={step === "gps" ? "start" : "end"}
        onCancel={() => (step === "gps" ? fieldDb().interviews.delete(id).then(() => go({ name: "assignment", id: assignment.id })) : save({ step: "summary" }))}
        onDone={async (point, extra) => {
          if (step === "gps") {
            await save({ gpsStart: point ?? undefined, ...extra, startedAt: new Date().toISOString(), step: afterGps });
          } else {
            await finishInterview(interview, "COMPLETED", def, resp, { gpsEnd: point ?? undefined });
            sync();
          }
        }}
      />
    );
  }

  if (step === "consent") {
    return (
      <Screen title={t("interview.consentTitle")}>
        <p className="text-base font-medium text-gray-600">{t("interview.consentRead")}</p>
        <p className="rounded-2xl border-2 border-gray-200 bg-white p-4 text-lg whitespace-pre-line text-gray-900">
          <FormattedText text={consentText ?? ""} />
        </p>
        <BigButton className="min-h-14 text-lg" onClick={() => save({ consent: true, step: asksDetails ? "details" : firstQuestionStep(interview) })}>
          ✓ {t("interview.agrees")}
        </BigButton>
        <BigButton tone="danger" onClick={() => end("REFUSED")}>
          {t("interview.refused")}
        </BigButton>
      </Screen>
    );
  }

  if (step === "details") {
    return <DetailsStep interview={interview} survey={survey} regionName={region?.name ?? "—"} onNext={(respondent) => save({ respondent, step: firstQuestionStep({ ...interview, respondent }) })} />;
  }

  if (step.startsWith("q:")) {
    const key = step.slice(2);
    const q = def.questions.find((x) => x.key === key);
    if (!q) return null;
    const at = interview.path.indexOf(key);
    const before = at >= 0 ? interview.path.slice(0, at) : interview.path;
    const previous = before.at(-1);

    const onAnswer = async (answer: LocalAnswer) => {
      const answers = { ...interview.answers, [key]: answer };
      const path = [...before, key];
      const next = nextQuestion(def, engineAnswers({ ...interview, answers }), resp, key);
      const now = new Date().toISOString();
      for (const skipped of next.notShown) answers[skipped] = { status: "NOT_SHOWN", answeredAt: now };
      await save({ answers, path, step: next.type === "question" ? `q:${next.key}` : "summary" });
    };

    return (
      <div>
        <div className="mx-auto flex max-w-xl justify-end px-4 pt-2">
          <button type="button" onClick={() => setMenu("open")} className="min-h-12 rounded-xl border-2 border-gray-300 px-4 text-base font-semibold text-gray-800">
            {t("interview.menu")}
          </button>
        </div>
        <QuestionStep
          key={key}
          def={def}
          q={q}
          no={before.length + 1}
          total={Math.max(def.questions.length, before.length + 1)}
          language={interview.language}
          initial={interview.answers[key]}
          canGoBack={Boolean(previous) && survey.settings.showBackButton !== false}
          onBack={() => previous && save({ step: `q:${previous}` })}
          onAnswer={onAnswer}
          upload={q.type === "FILE_UPLOAD" ? (file) => saveLocalFile(interview.localId, key, file).catch((e) => {
            throw new Error(e instanceof FieldFileError ? t(`question.fileError.${e.code}`) : t("errors.generic"));
          }) : undefined}
          knownFiles={files}
        />
        {menu !== "closed" && (
          <div className="fixed inset-0 z-50 flex items-end bg-black/40" role="dialog" aria-modal="true" onClick={() => setMenu("closed")}>
            <div className="w-full space-y-3 rounded-t-3xl bg-white p-5 pb-8" onClick={(e) => e.stopPropagation()}>
              {menu === "open" ? (
                <>
                  <BigButton tone="secondary" onClick={() => go({ name: "assignment", id: assignment.id })}>
                    {t("interview.pause")}
                  </BigButton>
                  <BigButton tone="danger" onClick={() => setMenu("stop")}>
                    {t("interview.stop")}
                  </BigButton>
                </>
              ) : (
                <>
                  <p className="text-lg font-bold text-gray-900">{t("interview.stopReason")}</p>
                  {(["left", "refused", "other"] as const).map((r) => (
                    <BigButton key={r} tone="secondary" onClick={() => end("STOPPED", t(`interview.reasons.${r}`))}>
                      {t(`interview.reasons.${r}`)}
                    </BigButton>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (step === "summary") {
    return (
      <SummaryStep
        def={def}
        interview={interview}
        path={interview.path}
        onEdit={(key) => save({ step: `q:${key}`, path: interview.path.slice(0, interview.path.indexOf(key)) })}
        onSave={() => save({ step: "gpsEnd" })}
      />
    );
  }

  // Done.
  const thanks = def.texts[interview.language]?.thankYou || def.texts[def.defaultLanguage]?.thankYou;
  return (
    <Screen className="py-8">
      {interview.outcome === "COMPLETED" && thanks && (
        <div className="space-y-2">
          <p className="text-base font-medium text-gray-600">{t("interview.thanks")}</p>
          <p className="rounded-2xl border-2 border-status-live bg-status-live/10 p-4 text-xl font-semibold text-gray-900">
            <FormattedText text={thanks} />
          </p>
        </div>
      )}
      <p role="status" className="text-lg text-gray-800">
        {interview.outcome === "REFUSED" ? t("interview.refusedSaved") : interview.outcome === "STOPPED" ? t("interview.stoppedSaved") : t("interview.saved")}
      </p>
      <BigButton
        className="min-h-14 text-lg"
        onClick={async () => {
          if (!assignment.versionId) return;
          const next = await saveInterview(newInterview(assignment, assignment.versionId));
          go({ name: "interview", id: next.localId });
        }}
      >
        {t("interview.newInterview")}
      </BigButton>
      <BigButton tone="secondary" onClick={() => go({ name: "assignment", id: assignment.id })}>
        {t("interview.home")}
      </BigButton>
    </Screen>
  );
}
