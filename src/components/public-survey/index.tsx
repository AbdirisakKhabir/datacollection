"use client";

import { useEffect, useRef, useState } from "react";
import { FONT_CLASS } from "@/components/surveys/survey-fonts";
import { OctagonAlertIcon } from "@/icons";
import { publicMessages } from "@/lib/public-messages";
import type { AnswerValue } from "@/server/survey-engine";
import { cn } from "@/utils";
import { publicApi } from "./api";
import MessageCard from "./message-card";
import MessageScreen from "./message-screen";
import PageForm from "./page-form";
import type { DetailsValue } from "./respondent-details";
import ResumePrompt from "./resume-prompt";
import StartScreen from "./start-screen";
import SurveyHeader from "./survey-header";
import type { PageStep, PublicSurveyInfo, Step } from "./types";

interface PublicSurveyProps {
  info: PublicSurveyInfo;
  resume: boolean;
}

type View = { kind: "start" } | { kind: "resume" } | { kind: "step"; step: Step };

const flatten = (errors?: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(errors ?? {}).map(([k, v]) => [k, v[0] ?? ""]));

/**
 * The public survey: start screen → pages → thank you. All state that
 * matters lives on the server; this keeps only the page being filled in.
 */
export default function PublicSurvey({ info, resume }: PublicSurveyProps) {
  const [view, setView] = useState<View>(resume ? { kind: "resume" } : { kind: "start" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [details, setDetails] = useState<DetailsValue>({ regionId: "", customerType: "", phone: "" });
  const [consent, setConsent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [pageKey, setPageKey] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const m = publicMessages(info.customTexts);

  // Counts the visit (once per device per day) and sets the device cookie.
  useEffect(() => {
    void publicApi(info.token, "");
  }, [info.token]);

  const show = (step: Step) => {
    setView({ kind: "step", step });
    setErrors({});
    setPageKey((k) => k + 1);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  };

  /** Runs one API call with the shared busy/error handling. */
  const run = async (path: string, body?: unknown) => {
    setBusy(true);
    setNotice(null);
    const res = await publicApi<Step>(info.token, path, body);
    setBusy(false);
    if (res.ok && res.data) {
      show(res.data);
      return res;
    }
    if (res.status === 0) setNotice(m.network);
    else if (res.status === 422) setErrors(flatten(res.errors));
    else if (res.status === 409 && path === "/answer") {
      // The page changed (another tab, or Back elsewhere): load the current one.
      const current = await publicApi<Step>(info.token, "/resume");
      if (current.ok && current.data) show(current.data);
      setNotice(res.message ?? m.pageChanged);
    } else if (res.status === 404 && path !== "/start") {
      setView({ kind: "start" });
    } else setNotice(res.message ?? m.network);
    return res;
  };

  const start = () => {
    if (info.consent && !consent) {
      setErrors({ consent: m.consentRequired });
      return;
    }
    void run("/start", {
      consent: consent || undefined,
      regionId: details.regionId || null,
      customerType: details.customerType || null,
      phone: details.phone.trim() ? `+252${details.phone.replace(/[\s-]/g, "").replace(/^\+?252/, "").replace(/^0/, "")}` : null,
      turnstileToken,
    });
  };

  if (info.block) {
    return <MessageScreen title={info.title} message={info.block.message} />;
  }

  const step = view.kind === "step" ? view.step : null;

  return (
    <main ref={top} className={cn("mx-auto w-full max-w-2xl space-y-3 px-4 py-4 sm:py-8", FONT_CLASS[info.style.fontFamily])}>
      {notice && (
        <p role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <OctagonAlertIcon className="size-4 shrink-0" />
          {notice}
        </p>
      )}

      {view.kind === "resume" && (
        <ResumePrompt
          title={info.title}
          m={m}
          busy={busy}
          onContinue={() => void run("/resume")}
          onStartAgain={() => setView({ kind: "start" })}
        />
      )}

      {view.kind === "start" && (
        <StartScreen
          info={info}
          m={m}
          details={details}
          errors={errors}
          consent={consent}
          busy={busy}
          onDetails={setDetails}
          onConsent={(v) => {
            setConsent(v);
            if (v) setErrors((e) => ({ ...e, consent: "" }));
          }}
          onTurnstile={setTurnstileToken}
          onStart={start}
        />
      )}

      {step?.type === "page" && (
        <PageForm
          key={pageKey}
          token={info.token}
          step={step as PageStep}
          m={m}
          title={info.title}
          intro={info.intro}
          busy={busy}
          serverErrors={errors}
          onSubmit={(values: Record<string, AnswerValue | null>, otherTexts) =>
            void run("/answer", { startKey: (step as PageStep).startKey, values, otherTexts })
          }
          onBack={() => void run("/back", {})}
        />
      )}

      {(step?.type === "end" || step?.type === "blocked") && (
        <>
          <SurveyHeader title={info.title} />
          <MessageCard message={step.type === "end" ? step.thankYou : step.message} />
        </>
      )}
    </main>
  );
}

