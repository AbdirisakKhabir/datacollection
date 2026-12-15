"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertTriangleIcon, OctagonAlertIcon } from "@/icons";
import type { Issue } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useIssueText } from "../surveys/common/use-issue-text";
import { questionTitle } from "./ops";
import { useBuilder, type PropertiesTab } from "./store";
import type { ValidationState } from "./use-validation";

const LOGIC_CODES = ["rule_backwards", "rule_missing_target", "condition_forward_ref", "condition_missing_question", "unreachable"];

/** Logic problems open the settings sheet; others are fixed on the card itself. */
export function tabForIssue(issue: Issue): PropertiesTab | undefined {
  return LOGIC_CODES.includes(issue.code) ? "logic" : undefined;
}

interface ValidationPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  validation: ValidationState;
}

export default function ValidationPanel({ open, onOpenChange, validation }: ValidationPanelProps) {
  const t = useTranslations("surveys.validation");
  const issueText = useIssueText();
  const s = useBuilder();
  const all = [...validation.errors, ...validation.warnings];
  const general = all.filter((i) => !i.questionKey);
  const groups = s.questions
    .map((q, i) => ({ q, n: i + 1, issues: validation.byQuestion.get(q.key) ?? [] }))
    .filter((g) => g.issues.length);

  const go = (issue: Issue) => {
    if (!issue.questionKey) return;
    s.setView("canvas");
    s.select(issue.questionKey, tabForIssue(issue));
    onOpenChange(false);
    setTimeout(() => document.getElementById(`question-${issue.questionKey}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const Row = ({ issue }: { issue: Issue }) => (
    <li>
      <button
        type="button"
        onClick={() => go(issue)}
        className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-start text-sm hover:bg-gray-50 dark:hover:bg-white/5"
      >
        {issue.severity === "error" ? (
          <OctagonAlertIcon className="mt-0.5 size-4 shrink-0 text-red-500" />
        ) : (
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />
        )}
        <span className={cn(issue.severity === "error" ? "text-red-700 dark:text-red-400" : "text-amber-800 dark:text-amber-300")}>
          {issueText(issue)}
        </span>
      </button>
    </li>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t("errors", { count: validation.errors.length })} · {t("warnings", { count: validation.warnings.length })}
          </p>
        </SheetHeader>
        {all.length === 0 ? (
          <p className="text-sm text-green-700 dark:text-green-400">{t("none")}</p>
        ) : (
          <div className="space-y-5">
            {general.length > 0 && (
              <section>
                <h4 className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">{t("survey")}</h4>
                <ul>{general.map((i, k) => <Row key={k} issue={i} />)}</ul>
              </section>
            )}
            {groups.map((g) => (
              <section key={g.q.key}>
                <h4 className="mb-1 truncate text-xs font-semibold tracking-wide text-gray-500 uppercase">
                  {t("question", { n: g.n })} · {questionTitle(g.q, s.language, s.defaultLanguage)}
                </h4>
                <ul>{g.issues.map((i, k) => <Row key={k} issue={i} />)}</ul>
              </section>
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
