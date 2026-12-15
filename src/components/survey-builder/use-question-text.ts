"use client";

import type { QuestionDef } from "@/server/survey-engine";
import { setQuestionText } from "./ops";
import { useBuilder } from "./store";

export type QuestionTextField = "text" | "helpText" | "lowLabel" | "highLabel";

/** Edits a question's text in the current language. */
export function useQuestionText(q: QuestionDef) {
  const s = useBuilder();
  const { language, defaultLanguage } = s;
  const own = q.texts[language] ?? { text: "" };
  const base = q.texts[defaultLanguage] ?? { text: "" };
  const other = language !== defaultLanguage;

  const setText = (field: QuestionTextField, value: string) =>
    s.edit((c) => setQuestionText(c, q.key, language, field, value), `text:${q.key}:${field}:${language}`);

  /** Placeholder: the default-language text when translating, otherwise `fallback`. */
  const placeholder = (field: QuestionTextField, fallback = "") => (other && base[field]) || fallback;

  return { own, base, other, setText, placeholder };
}
