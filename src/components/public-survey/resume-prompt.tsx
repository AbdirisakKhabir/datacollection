"use client";

import { Button } from "@/components/ui/button";
import type { PublicMessages } from "@/lib/public-messages";
import SurveyHeader from "./survey-header";

interface ResumePromptProps {
  title: string;
  m: PublicMessages;
  busy: boolean;
  onContinue: () => void;
  onStartAgain: () => void;
}

/** Shown when this browser has an unfinished response. */
export default function ResumePrompt({ title, m, busy, onContinue, onStartAgain }: ResumePromptProps) {
  return (
    <>
      <SurveyHeader title={title} />
      <section className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-theme-xs">
        <p className="mb-5 text-base text-gray-800">{m.welcomeBack}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Button variant="outline" size="lg" disabled={busy} onClick={onStartAgain}>
            {m.startAgain}
          </Button>
          <Button variant="survey" size="lg" disabled={busy} onClick={onContinue}>
            {m.continue}
          </Button>
        </div>
      </section>
    </>
  );
}
