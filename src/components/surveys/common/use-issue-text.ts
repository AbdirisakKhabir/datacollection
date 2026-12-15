"use client";

import { languageLabel } from "@/server/languages";
import type { Issue } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useCallback } from "react";

/** Translates a validation issue code into a sentence. */
export function useIssueText() {
  const t = useTranslations("surveys");
  return useCallback(
    (issue: Pick<Issue, "code" | "params" | "language">) => {
      const language = issue.language
        ? t.has(`languages.${issue.language}`)
          ? t(`languages.${issue.language}`)
          : languageLabel(issue.language)
        : "";
      return t(`issues.${issue.code}`, { ...(issue.params ?? {}), language } as Record<string, string | number>);
    },
    [t],
  );
}
