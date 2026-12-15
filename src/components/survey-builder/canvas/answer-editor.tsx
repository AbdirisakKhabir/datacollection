"use client";

import OptionSelect from "@/components/common/option-select";
import { Input } from "@/components/ui/input";
import { LIMITS, scaleRange, type QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { updateQuestion } from "../ops";
import { useBuilder } from "../store";
import { useQuestionText, type QuestionTextField } from "../use-question-text";
import ChoiceOptions, { ChoiceMark } from "./choice-options";

const num = (v: string) => (v.trim() === "" ? null : Number.parseInt(v, 10));

interface SmallNumberProps {
  id: string;
  label: string;
  value: number | null | undefined;
  readOnly: boolean;
  onChange: (v: number | null) => void;
}

function SmallNumber({ id, label, value, readOnly, onChange }: SmallNumberProps) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
      {label}
      <Input
        id={id}
        variant="underline"
        type="number"
        inputMode="numeric"
        value={value ?? ""}
        readOnly={readOnly}
        onChange={(e) => onChange(num(e.target.value))}
        className="h-8 w-20 text-center"
      />
    </label>
  );
}

function LabelInput({ q, field, label }: { q: QuestionDef; field: QuestionTextField; label: string }) {
  const s = useBuilder();
  const { own, setText, placeholder } = useQuestionText(q);
  return (
    <Input
      variant="underline"
      value={own[field] ?? ""}
      readOnly={s.readOnly}
      aria-label={label}
      placeholder={placeholder(field, label)}
      onChange={(e) => setText(field, e.target.value)}
      className="h-9"
    />
  );
}

/** What the respondent answers with, editable in place for the selected question. */
export default function AnswerEditor({ q }: { q: QuestionDef }) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const set = (patch: Partial<QuestionDef>) => s.edit((c) => updateQuestion(c, q.key, patch));

  switch (q.type) {
    case "DROPDOWN":
      return <ChoiceOptions q={q} mark="number" />;
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE":
      return (
        <div className="space-y-4">
          <ChoiceOptions q={q} allowOther />
          {q.type === "MULTIPLE_CHOICE" && (
            <div className="flex flex-wrap gap-6 ps-6">
              <SmallNumber id={`${q.key}-min-sel`} label={t("props.minSelections")} value={q.minSelections} readOnly={s.readOnly} onChange={(v) => set({ minSelections: v })} />
              <SmallNumber id={`${q.key}-max-sel`} label={t("props.maxSelections")} value={q.maxSelections} readOnly={s.readOnly} onChange={(v) => set({ maxSelections: v })} />
            </div>
          )}
        </div>
      );
    case "PARAGRAPH":
      return (
        <div className="flex flex-wrap items-end gap-6">
          <p className="w-3/4 min-w-48 border-b border-dotted border-gray-300 pb-1 text-sm text-gray-400 dark:border-gray-600 dark:text-gray-500">{t("builder.longAnswer")}</p>
          <SmallNumber id={`${q.key}-maxlen`} label={t("props.maxLength")} value={q.maxLength} readOnly={s.readOnly} onChange={(v) => set({ maxLength: v })} />
        </div>
      );
    case "DATE":
    case "TIME":
      return (
        <p className="w-48 border-b border-dotted border-gray-300 pb-1 text-sm text-gray-400 dark:border-gray-600 dark:text-gray-500">
          {q.type === "DATE" ? t("builder.dateAnswer") : t("builder.timeAnswer")}
        </p>
      );
    case "FILE_UPLOAD":
      return (
        <div className="space-y-3 text-sm text-gray-600 dark:text-gray-400">
          <p>{t("builder.fileTypes")}</p>
          <label className="flex items-center gap-3">
            {t("builder.maxFiles")}
            <OptionSelect
              size="sm"
              className="w-24"
              ariaLabel={t("builder.maxFiles")}
              disabled={s.readOnly}
              value={String(q.maxSelections ?? 1)}
              options={Array.from({ length: LIMITS.MAX_FILES }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))}
              onChange={(v) => set({ maxSelections: Number(v) || 1 })}
            />
          </label>
        </div>
      );
    case "LINEAR_SCALE": {
      const { min, max } = scaleRange(q);
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400">
            <OptionSelect size="sm" className="w-20" ariaLabel={t("builder.scaleFrom")} disabled={s.readOnly} value={String(min)} options={[0, 1].map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => set({ minValue: Number(v) })} />
            {t("builder.scaleTo")}
            <OptionSelect
              size="sm"
              className="w-20"
              ariaLabel={t("builder.scaleUpTo")}
              disabled={s.readOnly}
              value={String(max)}
              options={Array.from({ length: LIMITS.SCALE_MAX_TOP - 1 }, (_, i) => ({ value: String(i + 2), label: String(i + 2) }))}
              onChange={(v) => set({ maxValue: Number(v) })}
            />
          </div>
          <div className="grid max-w-md grid-cols-[2rem_1fr] items-center gap-x-3 gap-y-2 text-sm text-gray-500 dark:text-gray-400">
            <span className="text-end">{min}</span>
            <LabelInput q={q} field="lowLabel" label={t("builder.scaleLabel", { n: min })} />
            <span className="text-end">{max}</span>
            <LabelInput q={q} field="highLabel" label={t("builder.scaleLabel", { n: max })} />
          </div>
        </div>
      );
    }
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      return (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">{t("builder.rows")}</p>
            <ChoiceOptions q={q} list="rows" mark="number" />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">{t("builder.columns")}</p>
            <ChoiceOptions q={q} mark={q.type === "CHECKBOX_GRID" ? "checkbox" : "radio"} addLabel={t("builder.addColumn")} />
          </div>
        </div>
      );
    case "TEXT":
      return (
        <div className="flex flex-wrap items-end gap-6">
          <p className="w-1/2 min-w-48 border-b border-dotted border-gray-300 pb-1 text-sm text-gray-400 dark:border-gray-600 dark:text-gray-500">{t("builder.shortAnswer")}</p>
          <SmallNumber id={`${q.key}-maxlen`} label={t("props.maxLength")} value={q.maxLength} readOnly={s.readOnly} onChange={(v) => set({ maxLength: v })} />
        </div>
      );
    case "NUMBER":
      return (
        <div className="space-y-4">
          <p className="w-1/2 min-w-48 border-b border-dotted border-gray-300 pb-1 text-sm text-gray-400 dark:border-gray-600 dark:text-gray-500">{t("builder.numberAnswer")}</p>
          <div className="flex flex-wrap gap-6">
            <SmallNumber id={`${q.key}-min`} label={t("props.minValue")} value={q.minValue} readOnly={s.readOnly} onChange={(v) => set({ minValue: v })} />
            <SmallNumber id={`${q.key}-max`} label={t("props.maxValue")} value={q.maxValue} readOnly={s.readOnly} onChange={(v) => set({ maxValue: v })} />
          </div>
        </div>
      );
    case "RATING":
    case "NPS": {
      const points = q.type === "RATING" ? [1, 2, 3, 4, 5] : Array.from({ length: 11 }, (_, i) => i);
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {points.map((p) => (
              <span key={p} className="flex size-8 items-center justify-center rounded-full border border-gray-300 text-xs text-gray-600 dark:border-gray-600 dark:text-gray-400">
                {p}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <LabelInput q={q} field="lowLabel" label={t("props.lowLabel")} />
            <LabelInput q={q} field="highLabel" label={t("props.highLabel")} />
          </div>
        </div>
      );
    }
    case "YES_NO":
      return (
        <ul className="space-y-1 ps-6">
          {(
            [
              ["lowLabel", t("props.yesLabel"), t("logic.yes")],
              ["highLabel", t("props.noLabel"), t("logic.no")],
            ] as const
          ).map(([field, label, fallback]) => (
            <li key={field} className="flex items-center gap-3">
              <ChoiceMark multiple={false} />
              <div className="flex-1">
                <LabelInput q={q} field={field} label={`${label} (${fallback})`} />
              </div>
            </li>
          ))}
        </ul>
      );
  }
}
