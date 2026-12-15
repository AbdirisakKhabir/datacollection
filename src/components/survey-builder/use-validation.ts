"use client";

import { validateSurvey, type Channel, type Issue } from "@/server/survey-engine";
import { useMemo } from "react";
import { useBuilder } from "./store";

export interface SurveySettings {
  channels: Channel[];
  startAt: string | null;
  endAt: string | null;
  regionTarget: "ALL" | "SELECTED";
  regionIds: string[];
  quotas: { regionId: string; target: number }[];
  responseLimit: number | null;
}

/** Runs the survey engine's validation on the builder content as you edit. */
export function useValidation(settings: SurveySettings) {
  const texts = useBuilder((s) => s.texts);
  const questions = useBuilder((s) => s.questions);
  const languages = useBuilder((s) => s.languages);
  const defaultLanguage = useBuilder((s) => s.defaultLanguage);

  return useMemo(() => {
    const result = validateSurvey(
      { versionId: "", defaultLanguage, languages, texts, questions },
      { ...settings, skipPastEndCheck: false },
    );
    const byQuestion = new Map<string, Issue[]>();
    for (const issue of [...result.errors, ...result.warnings]) {
      if (!issue.questionKey) continue;
      byQuestion.set(issue.questionKey, [...(byQuestion.get(issue.questionKey) ?? []), issue]);
    }
    return { ...result, byQuestion };
  }, [texts, questions, languages, defaultLanguage, settings]);
}

export type ValidationState = ReturnType<typeof useValidation>;
