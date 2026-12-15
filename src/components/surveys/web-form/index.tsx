"use client";

import { Button } from "@/components/ui/button";
import { ChevronLeftIcon } from "@/icons";
import {
  DEFAULT_STYLE,
  firstKey,
  nextQuestion,
  pageCount,
  walkPage,
  type AnswerValue,
  type Answers,
  type RespondentContext,
  type SurveyDefinition,
} from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import FormattedText from "../formatted-text";
import type { PathStep } from "../preview/types";
import { FONT_CLASS, QUESTION_SIZE } from "../survey-fonts";
import FormHeader from "./form-header";
import QuestionField from "./question-field";

interface WebFormProps {
  def: SurveyDefinition;
  respondent: Omit<RespondentContext, "channel">;
  /** The explanation of the path taken so far (for the preview). */
  onPath?: (steps: PathStep[]) => void;
  /** Called with the final answers on Submit. */
  onSubmit?: (answers: Answers) => void;
}

const isEmpty = (v: AnswerValue | undefined) => v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * The respondent's web form, Google Forms style: one page of question
 * cards at a time, driven by the survey engine (logic, display conditions,
 * page breaks). Long pages scroll.
 */
export default function WebForm({ def, respondent, onPath, onSubmit }: WebFormProps) {
  const t = useTranslations("surveys.webForm");
  const resp: RespondentContext = useMemo(() => ({ ...respondent, channel: "WEB" }), [respondent]);
  const language = respondent.language;
  const style = def.style ?? DEFAULT_STYLE;
  const top = useRef<HTMLDivElement>(null);
  const labels = {
    required: t("required"),
    yourAnswer: t("yourAnswer"),
    clearSelection: t("clearSelection"),
    otherPlaceholder: t("otherPlaceholder"),
    choose: t("choose"),
    addFile: t("addFile"),
    removeFile: t("removeFile"),
    uploading: t("uploading"),
    file: t("file"),
    fileHint: t("fileHint"),
    uploadUnavailable: t("uploadUnavailable"),
  };

  const start = useMemo(() => firstKey(def, resp), [def, resp]);
  // Each entry is the first question of a page the respondent has visited.
  const [stack, setStack] = useState<string[]>(start ? [start] : []);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(start === null);
  const [pathGroups, setPathGroups] = useState<PathStep[][]>([]);

  const current = stack.at(-1) ?? null;
  const walk = current ? walkPage(def, answers, resp, current) : null;
  const pages = pageCount(def);
  const texts = def.texts[language] ?? {};
  const fallback = def.texts[def.defaultLanguage] ?? {};
  const intro = texts.intro || fallback.intro || null;
  const thankYou = texts.thankYou || fallback.thankYou || t("thankYou");

  const scrollTop = () => requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  const report = (groups: PathStep[][]) => {
    setPathGroups(groups);
    onPath?.(groups.flat());
  };

  const check = (key: string): string | null => {
    const q = def.questions.find((x) => x.key === key)!;
    const v = answers[key];
    if (isEmpty(v)) return q.isRequired ? t("requiredError") : null;
    if (q.type === "MULTIPLE_CHOICE" && Array.isArray(v)) {
      const min = q.minSelections ?? 1;
      const max = q.maxSelections ?? q.options.length;
      if (v.length < min || v.length > max) return t("selectBetween", { min, max });
    }
    if (q.type === "NUMBER" && typeof v === "number") {
      if ((q.minValue != null && v < q.minValue) || (q.maxValue != null && v > q.maxValue)) {
        return t("numberBetween", { min: q.minValue ?? "", max: q.maxValue ?? "" });
      }
    }
    return null;
  };

  const next = () => {
    if (!walk) return;
    const found: Record<string, string> = {};
    for (const key of walk.visible) {
      const e = check(key);
      if (e) found[key] = e;
    }
    setErrors(found);
    const firstError = walk.visible.find((k) => found[k]);
    if (firstError) {
      document.getElementById(`card-${firstError}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }

    // Final answers for this page: unanswered = skipped, hidden = not shown.
    const final: Answers = { ...answers };
    for (const key of walk.visible) if (isEmpty(answers[key])) final[key] = { status: "skipped" };
    for (const key of walk.notShown) final[key] = { status: "not_shown" };

    const steps: PathStep[] = [];
    if (stack.length === 1) steps.push({ from: null, to: walk.visible[0], reason: { kind: "start" }, notShown: [] });
    let exit = walk.exit;
    for (const key of walk.visible) {
      const r = nextQuestion(def, final, resp, key);
      const to = r.type === "question" ? r.key : null;
      steps.push({ from: key, to, reason: r.reason, notShown: r.notShown, answer: answers[key] ?? null });
      if (key === walk.visible.at(-1)) exit = r;
    }
    report([...pathGroups, steps]);

    if (exit.type === "end") {
      setDone(true);
      onSubmit?.(final);
    } else {
      setStack([...stack, exit.key]);
    }
    scrollTop();
  };

  const back = () => {
    if (done) setDone(false);
    else setStack(stack.slice(0, -1));
    report(pathGroups.slice(0, -1));
    setErrors({});
    scrollTop();
  };

  const isLast = walk?.exit.type === "end";

  return (
    <div ref={top} className={cn("mx-auto w-full max-w-2xl space-y-3", FONT_CLASS[style.fontFamily])}>
      <FormHeader
        intro={stack.length <= 1 && !done ? intro : null}
        page={walk?.page ?? Math.max(0, pages - 1)}
        pageCount={pages}
        showRequiredNote={!done && Boolean(walk?.visible.some((k) => def.questions.find((q) => q.key === k)?.isRequired))}
      />

      {done ? (
        <section className="rounded-lg border border-gray-200 bg-white p-6 text-center shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
          <p className="text-sm text-gray-800 dark:text-gray-200">
            <FormattedText text={thankYou} />
          </p>
          {pathGroups.length > 0 && (
            <Button variant="link" className="mt-4 text-sm" onClick={back}>
              {t("back")}
            </Button>
          )}
        </section>
      ) : (
        <>
          {walk?.visible.map((key) => {
            const q = def.questions.find((x) => x.key === key)!;
            return (
              <QuestionField
                key={key}
                def={def}
                q={q}
                language={language}
                value={answers[key]}
                error={errors[key] ?? null}
                sizeClass={QUESTION_SIZE[style.textSize]}
                labels={labels}
                onChange={(v) => {
                  setAnswers((a) => {
                    const copy = { ...a };
                    if (v === undefined) delete copy[key];
                    else copy[key] = v;
                    return copy;
                  });
                  if (errors[key]) setErrors((e) => ({ ...e, [key]: "" }));
                }}
              />
            );
          })}
          <div className="flex items-center justify-between gap-3 pt-2 pb-4">
            <div>
              {stack.length > 1 && (
                <Button variant="outline" onClick={back} className="bg-white dark:bg-gray-900">
                  <ChevronLeftIcon className="size-4 rtl:rotate-180" />
                  {t("back")}
                </Button>
              )}
            </div>
            <Button variant="survey" onClick={next} className="px-6">
              {isLast ? t("submit") : t("next")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
