"use client";

import type { Condition, LogicRuleDef, QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { useBuilder } from "./store";

/** Short, human sentences for conditions and rules ("Q1 is Poor → Q7"). */
export function useLogicText() {
  const t = useTranslations("surveys.logic");
  const questions = useBuilder((s) => s.questions);
  const language = useBuilder((s) => s.language);
  const defaultLanguage = useBuilder((s) => s.defaultLanguage);

  const number = useCallback((key: string) => questions.findIndex((q) => q.key === key) + 1, [questions]);

  const valueText = useCallback(
    (q: QuestionDef | undefined, value: unknown): string => {
      const list = Array.isArray(value) ? value : [value];
      return list
        .map((v) => {
          if (q?.type === "YES_NO") return v === "yes" ? t("yes") : v === "no" ? t("no") : String(v);
          const o = q?.options.find((x) => x.key === v);
          if (o) return o.labels[language] || o.labels[defaultLanguage] || o.value;
          return String(v ?? "");
        })
        .join(", ");
    },
    [t, language, defaultLanguage],
  );

  const condition = useCallback(
    (c: Condition) => {
      if (c.source === "respondent") {
        const v = Array.isArray(c.value) ? c.value.join(", ") : c.value;
        return `${t(`fields.${c.field}`)} ${t(`operators.${c.operator}`)} ${v}`;
      }
      const q = questions.find((x) => x.key === c.questionKey);
      const who = `Q${number(c.questionKey)}`;
      if (["answered", "skipped", "empty"].includes(c.operator)) return `${who} ${t(`operators.${c.operator}`)}`;
      if (c.operator === "between") return `${who} ${t("operators.between")} ${c.value}–${c.value2}`;
      return `${who} ${t(`operators.${c.operator}`)} ${valueText(q, c.value)}`;
    },
    [t, questions, number, valueText],
  );

  const conditions = useCallback(
    (list: Condition[], match: "ALL" | "ANY") => {
      if (list.length === 0) return t("summaryAlways");
      const joiner = match === "ANY" ? " / " : " + ";
      const shown = list.slice(0, 2).map(condition).join(joiner);
      return list.length > 2 ? `${shown} ${t("andMore", { count: list.length - 2 })}` : shown;
    },
    [t, condition],
  );

  const rule = useCallback(
    (r: LogicRuleDef) => {
      const cond = conditions(r.conditions, r.match);
      return r.action === "END"
        ? t("summaryEnd", { condition: cond })
        : t("summaryGoTo", { condition: cond, n: r.targetKey ? number(r.targetKey) : "?" });
    },
    [t, conditions, number],
  );

  return { condition, conditions, rule, number };
}
