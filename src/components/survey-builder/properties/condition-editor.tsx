"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PlusIcon, XIcon } from "@/icons";
import { LANGUAGES } from "@/server/languages";
import {
  CHANNELS,
  type AnswerOperator,
  type Condition,
  type ConditionGroup,
  type QuestionDef,
  type RespondentField,
  type RespondentOperator,
} from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useBuilder } from "../store";

export interface RegionOption {
  id: string;
  name: string;
  code: string;
}

export const ANSWER_OPS: Record<QuestionDef["type"], AnswerOperator[]> = {
  SINGLE_CHOICE: ["is", "is_not", "answered", "skipped"],
  YES_NO: ["is", "is_not", "answered", "skipped"],
  MULTIPLE_CHOICE: ["includes", "not_includes", "answered", "skipped"],
  NUMBER: ["eq", "neq", "gt", "lt", "between", "answered", "skipped"],
  RATING: ["eq", "neq", "gt", "lt", "between", "answered", "skipped"],
  NPS: ["eq", "neq", "gt", "lt", "between", "answered", "skipped"],
  TEXT: ["answered", "empty", "skipped"],
  PARAGRAPH: ["answered", "empty", "skipped"],
  DROPDOWN: ["is", "is_not", "answered", "skipped"],
  LINEAR_SCALE: ["eq", "neq", "gt", "lt", "between", "answered", "skipped"],
  FILE_UPLOAD: ["answered", "skipped"],
  CHOICE_GRID: ["answered", "skipped"],
  CHECKBOX_GRID: ["answered", "skipped"],
  DATE: ["answered", "skipped"],
  TIME: ["answered", "skipped"],
};
const RESPONDENT_OPS: Record<RespondentField, RespondentOperator[]> = {
  region: ["is", "is_not", "one_of"],
  customer_type: ["is", "is_not"],
  language: ["is", "is_not"],
  channel: ["is", "is_not", "one_of"],
};
const NO_VALUE: AnswerOperator[] = ["answered", "skipped", "empty"];

function defaultCondition(source: string, questions: QuestionDef[]): Condition {
  if (source.startsWith("r:")) {
    const field = source.slice(2) as RespondentField;
    return { source: "respondent", field, operator: "is", value: "" };
  }
  const key = source.slice(2);
  const q = questions.find((x) => x.key === key);
  const operator = q ? ANSWER_OPS[q.type][0] : "answered";
  return { source: "answer", questionKey: key, operator };
}

interface RowProps {
  condition: Condition;
  currentKey: string;
  /** Keys this condition may look at (in order). */
  allowedKeys: string[];
  regions: RegionOption[];
  readOnly: boolean;
  onChange: (c: Condition) => void;
  onRemove: () => void;
}

function MultiPick({ options, value, onChange, disabled }: { options: { value: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; disabled: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-1.5 text-xs text-gray-700 dark:text-gray-300">
          <Checkbox checked={value.includes(o.value)} disabled={disabled} onCheckedChange={(on) => onChange(on ? [...value, o.value] : value.filter((v) => v !== o.value))} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function ConditionRow({ condition: c, currentKey, allowedKeys, regions, readOnly, onChange, onRemove }: RowProps) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const questions = s.questions;
  const lang = s.language;

  const sourceOptions = [
    ...allowedKeys.map((key) => {
      const i = questions.findIndex((q) => q.key === key);
      const q = questions[i];
      const text = q?.texts[lang]?.text || q?.texts[s.defaultLanguage]?.text || key;
      return { value: `q:${key}`, label: key === currentKey ? t("logic.thisQuestion") : `Q${i + 1}. ${text}`.slice(0, 60) };
    }),
    // A survey has one language, so "language" isn't offered (older conditions on it still show).
    ...(["region", "customer_type", "channel", ...(c.source === "respondent" && c.field === "language" ? (["language"] as const) : [])] as const).map((f) => ({
      value: `r:${f}`,
      label: `${t("logic.respondent")}: ${t(`logic.fields.${f}`)}`,
    })),
  ];
  const source = c.source === "answer" ? `q:${c.questionKey}` : `r:${c.field}`;
  const q = c.source === "answer" ? questions.find((x) => x.key === c.questionKey) : undefined;
  const ops = c.source === "answer" ? (q ? ANSWER_OPS[q.type] : ["answered"]) : RESPONDENT_OPS[c.field];

  const valueOptions = (): { value: string; label: string }[] => {
    if (c.source === "answer") {
      if (q?.type === "YES_NO") return [{ value: "yes", label: t("logic.yes") }, { value: "no", label: t("logic.no") }];
      return (q?.options ?? []).map((o) => ({ value: o.key, label: o.labels[lang] || o.labels[s.defaultLanguage] || o.key }));
    }
    switch (c.field) {
      case "region":
        return regions.map((r) => ({ value: r.code, label: r.name }));
      case "customer_type":
        return [{ value: "prepaid", label: t("logic.customerTypes.prepaid") }, { value: "postpaid", label: t("logic.customerTypes.postpaid") }];
      case "language":
        return LANGUAGES.map((l) => ({ value: l.code, label: t.has(`languages.${l.code}`) ? t(`languages.${l.code}`) : l.label }));
      case "channel":
        return CHANNELS.map((ch) => ({ value: ch, label: t(`channels.${ch}`) }));
    }
  };

  const numeric = c.source === "answer" && q && ["NUMBER", "RATING", "NPS", "LINEAR_SCALE"].includes(q.type);
  const needsValue = c.source === "respondent" || !NO_VALUE.includes(c.operator);
  const multi = c.operator === "one_of";

  return (
    <div className="space-y-2 rounded-lg border border-gray-200 p-2.5 dark:border-gray-800">
      <div className="flex items-center gap-2">
        <OptionSelect
          size="sm"
          className="min-w-0 flex-1"
          ariaLabel={t("logic.if")}
          value={source}
          disabled={readOnly}
          options={sourceOptions}
          onChange={(v) => onChange(defaultCondition(v, questions))}
        />
        {!readOnly && (
          <Button variant="ghost" size="icon-xs" aria-label={t("logic.removeCondition")} onClick={onRemove}>
            <XIcon className="size-4" />
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <OptionSelect
          size="sm"
          className="w-36"
          ariaLabel={t("logic.ofThese")}
          value={c.operator}
          disabled={readOnly}
          options={ops.map((o) => ({ value: o, label: t(`logic.operators.${o}`) }))}
          onChange={(op) =>
            onChange(
              c.source === "answer"
                ? { ...c, operator: op as AnswerOperator, value: NO_VALUE.includes(op as AnswerOperator) ? undefined : c.value }
                : { ...c, operator: op as RespondentOperator, value: op === "one_of" ? (Array.isArray(c.value) ? c.value : c.value ? [c.value] : []) : Array.isArray(c.value) ? (c.value[0] ?? "") : c.value },
            )
          }
        />
        {needsValue &&
          (numeric ? (
            <>
              <Input
                type="number"
                className="h-9 w-20"
                aria-label={t("logic.value")}
                value={typeof c.value === "number" ? c.value : ""}
                readOnly={readOnly}
                onChange={(e) => onChange({ ...c, value: e.target.value === "" ? undefined : Number(e.target.value) } as Condition)}
              />
              {c.source === "answer" && c.operator === "between" && (
                <>
                  <span className="text-xs text-gray-500">{t("logic.value2")}</span>
                  <Input
                    type="number"
                    className="h-9 w-20"
                    aria-label={t("logic.value2")}
                    value={c.value2 ?? ""}
                    readOnly={readOnly}
                    onChange={(e) => onChange({ ...c, value2: e.target.value === "" ? undefined : Number(e.target.value) })}
                  />
                </>
              )}
            </>
          ) : multi ? (
            <MultiPick
              options={valueOptions()}
              value={Array.isArray(c.value) ? c.value : []}
              disabled={readOnly}
              onChange={(v) => onChange({ ...c, value: v } as Condition)}
            />
          ) : (
            <OptionSelect
              size="sm"
              className="min-w-32 flex-1"
              ariaLabel={t("logic.value")}
              value={typeof c.value === "string" ? c.value : ""}
              disabled={readOnly}
              placeholder={t("preview.choose")}
              options={valueOptions()}
              onChange={(v) => onChange({ ...c, value: v } as Condition)}
            />
          ))}
      </div>
    </div>
  );
}

interface GroupEditorProps {
  group: ConditionGroup;
  currentKey: string;
  allowedKeys: string[];
  regions: RegionOption[];
  readOnly: boolean;
  onChange: (g: ConditionGroup) => void;
}

/** "If [All|Any] of these are true:" plus the condition rows. */
export function ConditionGroupEditor({ group, currentKey, allowedKeys, regions, readOnly, onChange }: GroupEditorProps) {
  const t = useTranslations("surveys.logic");
  const questions = useBuilder((s) => s.questions);
  const firstSource = allowedKeys.length ? `q:${allowedKeys[allowedKeys.length - 1]}` : "r:region";
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <span>{t("if")}</span>
        <OptionSelect
          size="sm"
          className="w-24"
          ariaLabel={t("ofThese")}
          value={group.match}
          disabled={readOnly}
          options={[{ value: "ALL", label: t("all") }, { value: "ANY", label: t("any") }]}
          onChange={(m) => onChange({ ...group, match: m as "ALL" | "ANY" })}
        />
        <span>{t("ofThese")}</span>
      </div>
      {group.conditions.map((c, i) => (
        <ConditionRow
          key={i}
          condition={c}
          currentKey={currentKey}
          allowedKeys={allowedKeys}
          regions={regions}
          readOnly={readOnly}
          onChange={(next) => onChange({ ...group, conditions: group.conditions.map((x, j) => (j === i ? next : x)) })}
          onRemove={() => onChange({ ...group, conditions: group.conditions.filter((_, j) => j !== i) })}
        />
      ))}
      {!readOnly && (
        <Button variant="ghost" size="xs" onClick={() => onChange({ ...group, conditions: [...group.conditions, defaultCondition(firstSource, questions)] })}>
          <PlusIcon className="size-4" />
          {t("addCondition")}
        </Button>
      )}
    </div>
  );
}
