"use client";

import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import FormattedText from "@/components/surveys/formatted-text";
import { pt, type PublicMessages } from "@/lib/public-messages";
import RespondentDetails, { type DetailsValue } from "./respondent-details";
import SurveyHeader from "./survey-header";
import type { PublicSurveyInfo } from "./types";

// Only downloaded when the survey has the bot check on.
const Turnstile = dynamic(() => import("@marsidev/react-turnstile").then((mod) => mod.Turnstile), { ssr: false });

interface StartScreenProps {
  info: PublicSurveyInfo;
  m: PublicMessages;
  details: DetailsValue;
  errors: Record<string, string>;
  consent: boolean;
  busy: boolean;
  onDetails: (value: DetailsValue) => void;
  onConsent: (value: boolean) => void;
  onTurnstile: (token: string | null) => void;
  onStart: () => void;
}

/** Intro, consent, respondent details and the Start button. */
export default function StartScreen({ info, m, details, errors, consent, busy, onDetails, onConsent, onTurnstile, onStart }: StartScreenProps) {
  return (
    <>
      <SurveyHeader title={info.title} intro={info.intro}>
        <p className="text-xs text-gray-500">{pt(m, "minutes", { count: info.minutes })}</p>
      </SurveyHeader>

      <RespondentDetails info={info} m={m} value={details} errors={errors} onChange={onDetails} />

      {info.consent && (
        <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-theme-xs sm:p-6">
          <p className="mb-4 text-sm whitespace-pre-line text-gray-700">
            <FormattedText text={info.consent} />
          </p>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-medium text-gray-900">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => onConsent(e.target.checked)}
              className="size-5 rounded-sm border-gray-400 text-status-live focus:ring-status-live"
            />
            {m.agree}
          </label>
          {errors.consent && (
            <p role="alert" className="mt-2 text-xs text-red-600">
              {errors.consent}
            </p>
          )}
        </section>
      )}

      {info.turnstileSiteKey && (
        <div className="flex justify-center">
          <Turnstile
            siteKey={info.turnstileSiteKey}
            options={{ language: "en", size: "flexible" }}
            onSuccess={(token) => onTurnstile(token)}
            onExpire={() => onTurnstile(null)}
            onError={() => onTurnstile(null)}
          />
        </div>
      )}

      <div className="pt-1">
        <Button variant="survey" size="lg" onClick={onStart} disabled={busy} className="w-full px-8 text-base sm:ms-auto sm:flex sm:w-auto">
          {busy && <Spinner className="size-4" />}
          {m.start}
        </Button>
      </div>
      <p className="pb-4 text-center text-xs text-gray-500">{m.privacy}</p>
    </>
  );
}
