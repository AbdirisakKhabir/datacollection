import { evaluateGroup, isShown } from "./conditions";
import type { Answers, NextResult, PathReason, RespondentContext, SurveyDefinition } from "./types";

/**
 * Decides what comes after `currentKey` (or the first question when null):
 * 1. the current question's logic rules, in order — the first match wins;
 * 2. otherwise the next question in order;
 * 3. then any question whose display condition is false is passed over
 *    and reported in `notShown`.
 */
export function nextQuestion(
  def: SurveyDefinition,
  answers: Answers,
  respondent: RespondentContext,
  currentKey: string | null,
): NextResult {
  const questions = def.questions;
  let start: number;
  let reason: PathReason;

  if (currentKey === null) {
    start = 0;
    reason = { kind: "start" };
  } else {
    const index = questions.findIndex((q) => q.key === currentKey);
    if (index < 0) throw new Error(`Unknown question: ${currentKey}`);
    const current = questions[index];

    const ruleIndex = current.rules.findIndex((rule) =>
      evaluateGroup(rule.match, rule.conditions, answers, respondent),
    );
    if (ruleIndex >= 0) {
      const rule = current.rules[ruleIndex];
      reason = { kind: "rule", from: current.key, ruleIndex, action: rule.action, targetKey: rule.targetKey };
      if (rule.action === "END") return { type: "end", notShown: [], reason };
      const target = questions.findIndex((q) => q.key === rule.targetKey);
      // Invalid or backward targets are blocked at publish; fall back to order.
      start = target > index ? target : index + 1;
    } else {
      start = index + 1;
      reason = index + 1 < questions.length ? { kind: "default", from: current.key } : { kind: "last", from: current.key };
    }
  }

  const notShown: string[] = [];
  // Answers seen so far plus "not shown" marks, so later display conditions
  // can refer to questions passed over here.
  const working: Answers = { ...answers };
  for (let i = start; i < questions.length; i++) {
    const q = questions[i];
    if (isShown(q.displayConditions, working, respondent)) {
      return { type: "question", key: q.key, notShown, reason };
    }
    notShown.push(q.key);
    working[q.key] = { status: "not_shown" };
  }
  return { type: "end", notShown, reason };
}
