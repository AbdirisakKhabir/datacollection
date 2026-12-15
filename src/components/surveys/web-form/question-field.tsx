"use client";

import { OctagonAlertIcon, StarFilledIcon, StarIcon } from "@/icons";
import {
  optionLabel,
  questionText,
  yesNoLabels,
  type AnswerValue,
  type QuestionDef,
  type SurveyDefinition,
} from "@/server/survey-engine";
import { cn } from "@/utils";
import FormattedText from "../formatted-text";
import { DateInput, DropdownInput, FileInput, GridInput, LinearScaleInput, ParagraphInput, TimeInput, type UploadedFile, type Uploader } from "./more-inputs";
import { Box, Radio, ring, type QuestionLabels } from "./question-parts";

export type { QuestionLabels, UploadedFile, Uploader };

interface QuestionFieldProps {
  def: SurveyDefinition;
  q: QuestionDef;
  language: string;
  value: AnswerValue | undefined;
  error: string | null;
  sizeClass: string;
  labels: QuestionLabels;
  onChange: (value: AnswerValue | undefined) => void;
  /** Text typed for a picked "Other" option (shown only when given). */
  otherText?: string;
  onOtherChange?: (text: string) => void;
  /** Sends one file for a File upload question; absent where files can't be sent. */
  upload?: Uploader;
  /** Names of files already in answers. */
  knownFiles?: Record<string, UploadedFile>;
}

/** One question card in the Google Forms style. */
export default function QuestionField({
  def,
  q,
  language,
  value,
  error,
  sizeClass,
  labels,
  onChange,
  otherText,
  onOtherChange,
  upload,
  knownFiles,
}: QuestionFieldProps) {
  const t = (key: keyof QuestionLabels) => labels[key];
  const text = questionText(def, q, language);
  const id = `wf-${q.key}`;

  const otherInput = onOtherChange ? (
    <div className="ps-8 pb-1">
      <input
        type="text"
        maxLength={250}
        value={otherText ?? ""}
        placeholder={t("otherPlaceholder")}
        aria-label={t("otherPlaceholder")}
        onChange={(e) => onOtherChange(e.target.value)}
        className="w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1 text-sm text-gray-800 focus:border-b-2 focus:border-status-live focus:ring-0 dark:border-gray-600 dark:text-gray-100"
      />
    </div>
  ) : null;

  let input: React.ReactNode = null;
  const more = { def, q, language, id, value, labels, onChange };
  switch (q.type) {
    case "PARAGRAPH":
      input = <ParagraphInput {...more} />;
      break;
    case "DROPDOWN":
      input = <DropdownInput {...more} />;
      break;
    case "LINEAR_SCALE":
      input = <LinearScaleInput {...more} />;
      break;
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      input = <GridInput {...more} />;
      break;
    case "DATE":
      input = <DateInput {...more} />;
      break;
    case "TIME":
      input = <TimeInput {...more} />;
      break;
    case "FILE_UPLOAD":
      input = <FileInput {...more} upload={upload} known={knownFiles} />;
      break;
    case "SINGLE_CHOICE":
      input = (
        <div
          role="radiogroup"
          aria-labelledby={`${id}-label`}
          className="space-y-1"
        >
          {q.options.map((o) => (
            <div key={o.key}>
              <button
                type="button"
                role="radio"
                aria-checked={value === o.key}
                onClick={() => onChange(o.key)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md px-1 py-2 text-start text-sm text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5",
                  ring,
                )}
              >
                <Radio checked={value === o.key} />
                <FormattedText text={optionLabel(def, o, language)} />
              </button>
              {o.isOther && value === o.key && otherInput}
            </div>
          ))}
          {value !== undefined && !q.isRequired && (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              className="ms-auto block px-1 pt-1 text-xs font-medium text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
            >
              {t("clearSelection")}
            </button>
          )}
        </div>
      );
      break;
    case "MULTIPLE_CHOICE": {
      const list = Array.isArray(value) ? value : [];
      input = (
        <div role="group" aria-labelledby={`${id}-label`} className="space-y-1">
          {q.options.map((o) => {
            const on = list.includes(o.key);
            return (
              <div key={o.key}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() =>
                    onChange(
                      on ? list.filter((k) => k !== o.key) : [...list, o.key],
                    )
                  }
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-1 py-2 text-start text-sm text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5",
                    ring,
                  )}
                >
                  <Box checked={on} />
                  <FormattedText text={optionLabel(def, o, language)} />
                </button>
                {o.isOther && on && otherInput}
              </div>
            );
          })}
        </div>
      );
      break;
    }
    case "TEXT":
      input = (
        <textarea
          id={id}
          rows={1}
          maxLength={q.maxLength ?? 250}
          value={typeof value === "string" ? value : ""}
          placeholder={t("yourAnswer")}
          aria-labelledby={`${id}-label`}
          onChange={(e) => onChange(e.target.value || undefined)}
          className="field-sizing-content w-full resize-none border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-800 focus:border-b-2 focus:border-status-live focus:ring-0 dark:border-gray-600 dark:text-gray-100"
        />
      );
      break;
    case "NUMBER":
      input = (
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={q.minValue ?? undefined}
          max={q.maxValue ?? undefined}
          value={typeof value === "number" ? value : ""}
          placeholder={t("yourAnswer")}
          aria-labelledby={`${id}-label`}
          onChange={(e) =>
            onChange(e.target.value === "" ? undefined : Number(e.target.value))
          }
          className="w-full max-w-xs border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-800 focus:border-b-2 focus:border-status-live focus:ring-0 dark:border-gray-600 dark:text-gray-100"
        />
      );
      break;
    case "RATING":
      input = (
        <div className="w-fit max-w-full">
          <div className="flex items-end gap-2 sm:gap-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-label={String(n)} aria-pressed={value === n} onClick={() => onChange(n)} className={cn("flex flex-col items-center gap-1 rounded-md px-1 text-amber-400", ring)}>
                <span className="text-xs text-gray-600 dark:text-gray-400">{n}</span>
                {typeof value === "number" && n <= value ? <StarFilledIcon className="size-8" /> : <StarIcon className="size-8" />}
              </button>
            ))}
          </div>
          {(text.lowLabel || text.highLabel) && (
            <div className="mt-2 flex justify-between gap-4 text-xs text-gray-600 dark:text-gray-400">
              <FormattedText text={text.lowLabel ?? ""} />
              <FormattedText text={text.highLabel ?? ""} className="text-end" />
            </div>
          )}
        </div>
      );
      break;
    case "NPS":
      input = (
        <div>
          <div className="grid grid-cols-11 gap-1">
            {Array.from({ length: 11 }, (_, n) => (
              <label
                key={n}
                className="flex cursor-pointer flex-col items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400"
              >
                {n}
                <button
                  type="button"
                  role="radio"
                  aria-checked={value === n}
                  aria-label={String(n)}
                  onClick={() => onChange(n)}
                  className={cn("rounded-full", ring)}
                >
                  <Radio checked={value === n} />
                </button>
              </label>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-gray-600 dark:text-gray-400">
            <FormattedText text={text.lowLabel} />
            <FormattedText text={text.highLabel} />
          </div>
        </div>
      );
      break;
    case "YES_NO": {
      const yn = yesNoLabels(def, q, language);
      input = (
        <div
          role="radiogroup"
          aria-labelledby={`${id}-label`}
          className="space-y-1"
        >
          {(["yes", "no"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={value === k}
              onClick={() => onChange(k)}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-1 py-2 text-start text-sm text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5",
                ring,
              )}
            >
              <Radio checked={value === k} />
              {k === "yes" ? yn.yes : yn.no}
            </button>
          ))}
        </div>
      );
      break;
    }
  }

  return (
    <section
      id={`card-${q.key}`}
      className={cn(
        "rounded-lg border bg-white p-6 shadow-theme-xs dark:bg-gray-900",
        error
          ? "border-red-500 dark:border-red-500/70"
          : "border-gray-200 dark:border-gray-800",
      )}
    >
      <h3
        id={`${id}-label`}
        className={cn(
          "mb-1 font-medium text-gray-900 dark:text-white",
          sizeClass,
        )}
      >
        <FormattedText text={text.text} />
        {q.isRequired && (
          <span className="ms-1 text-red-600" aria-label={t("required")}>
            *
          </span>
        )}
      </h3>
      {text.helpText && (
        <p className="mb-3 text-xs text-gray-600 dark:text-gray-400">
          <FormattedText text={text.helpText} />
        </p>
      )}
      <div className="mt-4">{input}</div>
      {error && (
        <p
          role="alert"
          className="mt-3 flex items-center gap-2 text-xs text-red-600 dark:text-red-400"
        >
          <OctagonAlertIcon className="size-4" />
          {error}
        </p>
      )}
    </section>
  );
}
