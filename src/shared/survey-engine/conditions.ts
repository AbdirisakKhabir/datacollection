import type {
  AnswerEntry,
  Answers,
  Condition,
  ConditionGroup,
  MatchMode,
  RespondentContext,
} from "./types";

function isStatus(entry: AnswerEntry | undefined): entry is { status: "skipped" | "not_shown" } {
  return typeof entry === "object" && entry !== null && !Array.isArray(entry) && "status" in entry;
}

/** The answer value, or undefined when skipped / not shown / not reached. */
export function answerValue(answers: Answers, key: string) {
  const entry = answers[key];
  if (entry === undefined || isStatus(entry)) return undefined;
  return entry;
}

function isEmptyValue(v: unknown) {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
}

const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String) : v === undefined || v === null ? [] : [String(v)];

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

function evalAnswer(c: Extract<Condition, { source: "answer" }>, answers: Answers): boolean {
  const value = answerValue(answers, c.questionKey);
  switch (c.operator) {
    case "answered":
      return !isEmptyValue(value);
    case "skipped":
      return value === undefined;
    case "empty":
      return isEmptyValue(value);
  }
  if (value === undefined) return false;

  switch (c.operator) {
    case "is":
    case "is_not": {
      // Single choice / Yes-No / text: equality. Multiple choice: contains.
      // A list in `value` means "is one of".
      const wanted = asList(c.value).map(norm);
      const given = asList(value).map(norm);
      const hit = given.some((g) => wanted.includes(g));
      return c.operator === "is" ? hit : !hit;
    }
    case "includes":
    case "not_includes": {
      const wanted = asList(c.value).map(norm);
      const given = asList(value).map(norm);
      const hit = wanted.some((w) => given.includes(w));
      return c.operator === "includes" ? hit : !hit;
    }
  }

  const n = typeof value === "number" ? value : Number(value);
  const a = Number(c.value);
  if (Number.isNaN(n) || Number.isNaN(a)) return false;
  switch (c.operator) {
    case "eq":
      return n === a;
    case "neq":
      return n !== a;
    case "gt":
      return n > a;
    case "lt":
      return n < a;
    case "between": {
      const b = Number(c.value2);
      if (Number.isNaN(b)) return false;
      return n >= Math.min(a, b) && n <= Math.max(a, b);
    }
  }
  return false;
}

function respondentValue(field: string, r: RespondentContext): string | undefined {
  switch (field) {
    case "region":
      return r.region;
    case "customer_type":
      return r.customerType;
    case "language":
      return r.language;
    case "channel":
      return r.channel;
  }
  return undefined;
}

function evalRespondent(c: Extract<Condition, { source: "respondent" }>, r: RespondentContext): boolean {
  const actual = respondentValue(c.field, r);
  if (actual === undefined) return c.operator === "is_not";
  const wanted = asList(c.value).map(norm);
  const hit = wanted.includes(norm(actual));
  return c.operator === "is_not" ? !hit : hit;
}

export function evaluateCondition(c: Condition, answers: Answers, respondent: RespondentContext) {
  return c.source === "answer" ? evalAnswer(c, answers) : evalRespondent(c, respondent);
}

/** ALL = every condition true, ANY = at least one. An empty list is always true. */
export function evaluateGroup(
  match: MatchMode,
  conditions: Condition[],
  answers: Answers,
  respondent: RespondentContext,
): boolean {
  if (conditions.length === 0) return true;
  return match === "ANY"
    ? conditions.some((c) => evaluateCondition(c, answers, respondent))
    : conditions.every((c) => evaluateCondition(c, answers, respondent));
}

export function isShown(group: ConditionGroup | null | undefined, answers: Answers, respondent: RespondentContext) {
  if (!group || group.conditions.length === 0) return true;
  return evaluateGroup(group.match, group.conditions, answers, respondent);
}
