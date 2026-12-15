import { KEY_REGEX } from "@/lib/validation/survey";
import type {
  Condition,
  ConditionGroup,
  LogicRuleDef,
  OptionDef,
  QuestionDef,
  QuestionType,
  SurveyStyle,
  SurveyTexts,
} from "@/server/survey-engine";
import { CHOICE_TYPES, GRID_TYPES, LIMITS } from "@/server/survey-engine";

/** Which list of a question an option edit is for: the options (grid columns) or the grid rows. */
export type OptionList = "options" | "rows";

/**
 * Pure editing operations on the builder content. Each returns new data;
 * the store records them for undo/redo and autosave.
 */
export interface Content {
  texts: Record<string, SurveyTexts>;
  questions: QuestionDef[];
  /** Web form look; part of the draft so it can be undone and is autosaved. */
  style?: SurveyStyle | null;
}

/** Respondent-facing defaults for new questions, per language. */
const DEFAULT_LABELS: Record<string, { npsLow: string; npsHigh: string; other: string }> = {
  en: { npsLow: "Not likely", npsHigh: "Very likely", other: "Other (please say)" },
  so: { npsLow: "Ma dhici karto", npsHigh: "Aad u badan", other: "Kale (fadlan sheeg)" },
};

const label = (lang: string, field: keyof (typeof DEFAULT_LABELS)["en"]) =>
  DEFAULT_LABELS[lang]?.[field] ?? DEFAULT_LABELS.en[field];

/** A key like `q_network_quality` from text, unique among `taken`. */
export function slugKey(text: string, taken: Iterable<string>, prefix = "q") {
  const base =
    `${prefix}_${text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .split("_")
      .filter(Boolean)
      .slice(0, 5)
      .join("_")}`.replace(/_+$/, "") || prefix;
  const safe = KEY_REGEX.test(base) ? base.slice(0, 50) : prefix;
  const used = new Set(taken);
  if (!used.has(safe) && safe !== prefix) return safe;
  for (let i = 1; ; i++) {
    const candidate = `${safe}_${i}`;
    if (!used.has(candidate)) return candidate;
  }
}

function newOption(n: number, languages: string[], taken: string[], prefix = "opt"): OptionDef {
  const key = slugKey(String(n), taken, prefix);
  return { key, value: String(n), isOther: false, labels: Object.fromEntries(languages.map((l) => [l, ""])) };
}

export function newQuestion(type: QuestionType, languages: string[], takenKeys: string[]): QuestionDef {
  const texts = Object.fromEntries(
    languages.map((l) => [
      l,
      type === "NPS"
        ? { text: "", lowLabel: label(l, "npsLow"), highLabel: label(l, "npsHigh") }
        : { text: "" },
    ]),
  );
  const q: QuestionDef = {
    key: slugKey(type.toLowerCase().replace(/_/g, " "), takenKeys),
    type,
    isRequired: true,
    allowOther: false,
    texts,
    options: [],
    rules: [],
  };
  if (CHOICE_TYPES.includes(type) || GRID_TYPES.includes(type)) {
    const a = newOption(1, languages, []);
    q.options = [a, newOption(2, languages, [a.key])];
  }
  if (GRID_TYPES.includes(type)) {
    const r = newOption(1, languages, q.options.map((o) => o.key), "row");
    q.rows = [r, newOption(2, languages, [...q.options.map((o) => o.key), r.key], "row")];
  }
  if (type === "MULTIPLE_CHOICE") q.minSelections = 1;
  if (type === "TEXT") q.maxLength = LIMITS.TEXT_DEFAULT_LENGTH;
  if (type === "PARAGRAPH") q.maxLength = LIMITS.PARAGRAPH_DEFAULT_LENGTH;
  if (type === "LINEAR_SCALE") {
    q.minValue = LIMITS.SCALE_DEFAULT_MIN;
    q.maxValue = LIMITS.SCALE_DEFAULT_MAX;
  }
  if (type === "FILE_UPLOAD") q.maxSelections = 1;
  return q;
}

export function insertQuestion(c: Content, q: QuestionDef, index = c.questions.length): Content {
  const questions = [...c.questions];
  questions.splice(Math.max(0, Math.min(index, questions.length)), 0, q);
  return { ...c, questions };
}

export function moveQuestion(c: Content, from: number, to: number): Content {
  if (from === to || from < 0 || to < 0 || from >= c.questions.length || to >= c.questions.length) return c;
  const questions = [...c.questions];
  const [q] = questions.splice(from, 1);
  questions.splice(to, 0, q);
  return { ...c, questions };
}

export function updateQuestion(c: Content, key: string, patch: Partial<QuestionDef>): Content {
  return { ...c, questions: c.questions.map((q) => (q.key === key ? { ...q, ...patch } : q)) };
}

export function setQuestionText(
  c: Content,
  key: string,
  language: string,
  field: "text" | "helpText" | "lowLabel" | "highLabel",
  value: string,
): Content {
  return {
    ...c,
    questions: c.questions.map((q) =>
      q.key === key
        ? { ...q, texts: { ...q.texts, [language]: { ...(q.texts[language] ?? { text: "" }), [field]: value } } }
        : q,
    ),
  };
}

export function setSurveyText(c: Content, language: string, field: keyof SurveyTexts, value: string): Content {
  return { ...c, texts: { ...c.texts, [language]: { ...c.texts[language], [field]: value } } };
}

/* ------------------------------ keys and references ------------------------------ */

function remapConditions(conditions: Condition[], from: string, to: string): Condition[] {
  return conditions.map((cond) =>
    cond.source === "answer" && cond.questionKey === from ? { ...cond, questionKey: to } : cond,
  );
}

/** Renames a question key and every rule/condition that points at it. */
export function renameKey(c: Content, from: string, to: string): Content {
  if (from === to) return c;
  return {
    ...c,
    questions: c.questions.map((q) => ({
      ...q,
      key: q.key === from ? to : q.key,
      rules: q.rules.map((r) => ({
        ...r,
        targetKey: r.targetKey === from ? to : r.targetKey,
        conditions: remapConditions(r.conditions, from, to),
      })),
      displayConditions: q.displayConditions
        ? { ...q.displayConditions, conditions: remapConditions(q.displayConditions.conditions, from, to) }
        : q.displayConditions,
    })),
  };
}

/** Rules (and conditions) elsewhere that point at `key`. */
export function incomingRefs(c: Content, key: string) {
  let rules = 0;
  for (const q of c.questions) {
    if (q.key === key) continue;
    for (const r of q.rules) {
      if (r.targetKey === key || r.conditions.some((x) => x.source === "answer" && x.questionKey === key)) rules++;
    }
    if (q.displayConditions?.conditions.some((x) => x.source === "answer" && x.questionKey === key)) rules++;
  }
  return rules;
}

/** Deletes a question and any rule or condition that points at it. */
export function deleteQuestion(c: Content, key: string): Content {
  const dropRefs = (conditions: Condition[]) =>
    conditions.filter((x) => !(x.source === "answer" && x.questionKey === key));
  return {
    ...c,
    questions: c.questions
      .filter((q) => q.key !== key)
      .map((q) => {
        // A rule that only looked at the deleted question goes with it.
        const rules = q.rules
          .filter((r) => r.targetKey !== key)
          .flatMap((r) => {
            const kept = dropRefs(r.conditions);
            if (kept.length === r.conditions.length) return [r];
            return kept.length ? [{ ...r, conditions: kept }] : [];
          });
        const display = q.displayConditions
          ? { ...q.displayConditions, conditions: dropRefs(q.displayConditions.conditions) }
          : q.displayConditions;
        return { ...q, rules, displayConditions: display?.conditions.length ? display : null };
      }),
  };
}

export function duplicateQuestion(c: Content, key: string): { content: Content; newKey: string } {
  const index = c.questions.findIndex((q) => q.key === key);
  if (index < 0) return { content: c, newKey: key };
  const copy = structuredClone(c.questions[index]);
  copy.key = slugKey(`${key.replace(/^q_/, "")} copy`, c.questions.map((q) => q.key));
  // Rules can't point back to the original; drop any that would now go backwards.
  copy.rules = copy.rules.filter((r) => r.action === "END" || r.targetKey !== key);
  return { content: insertQuestion(c, copy, index + 1), newKey: copy.key };
}

/* ------------------------------ options ------------------------------ */

export function addOption(c: Content, key: string, languages: string[], list: OptionList = "options"): Content {
  const q = c.questions.find((x) => x.key === key);
  const items = q?.[list] ?? [];
  if (!q || items.length >= (list === "rows" ? LIMITS.MAX_ROWS : LIMITS.MAX_OPTIONS)) return c;
  const regular = items.filter((o) => !o.isOther);
  const other = items.filter((o) => o.isOther);
  // Rows and columns share one key space.
  const taken = [...q.options, ...(q.rows ?? [])].map((o) => o.key);
  const option = newOption(regular.length + 1, languages, taken, list === "rows" ? "row" : "opt");
  return updateQuestion(c, key, { [list]: [...regular, option, ...other] });
}

export function removeOption(c: Content, key: string, optionKey: string, list: OptionList = "options"): Content {
  const q = c.questions.find((x) => x.key === key);
  if (!q) return c;
  const items = (q[list] ?? []).filter((o) => o.key !== optionKey);
  if (list === "rows") return updateQuestion(c, key, { rows: items });
  return updateQuestion(c, key, { options: items, allowOther: items.some((o) => o.isOther) });
}

export function moveOption(c: Content, key: string, from: number, to: number, list: OptionList = "options"): Content {
  const q = c.questions.find((x) => x.key === key);
  const items = [...(q?.[list] ?? [])];
  if (!q || from === to || to < 0 || to >= items.length) return c;
  const [o] = items.splice(from, 1);
  items.splice(to, 0, o);
  return updateQuestion(c, key, { [list]: items });
}

export function setOption(c: Content, key: string, optionKey: string, patch: Partial<OptionDef>, list: OptionList = "options"): Content {
  const q = c.questions.find((x) => x.key === key);
  if (!q) return c;
  return updateQuestion(c, key, { [list]: (q[list] ?? []).map((o) => (o.key === optionKey ? { ...o, ...patch } : o)) });
}

export function setOptionLabel(c: Content, key: string, optionKey: string, language: string, value: string, list: OptionList = "options"): Content {
  const q = c.questions.find((x) => x.key === key);
  const o = q?.[list]?.find((x) => x.key === optionKey);
  if (!o) return c;
  return setOption(c, key, optionKey, { labels: { ...o.labels, [language]: value } }, list);
}

/** Adds or removes the "Other (please say)" option. */
export function setAllowOther(c: Content, key: string, on: boolean, languages: string[]): Content {
  const q = c.questions.find((x) => x.key === key);
  if (!q) return c;
  const regular = q.options.filter((o) => !o.isOther);
  if (!on) return updateQuestion(c, key, { allowOther: false, options: regular });
  if (q.options.some((o) => o.isOther)) return updateQuestion(c, key, { allowOther: true });
  const other: OptionDef = {
    key: slugKey("other", q.options.map((o) => o.key), "opt"),
    value: "other",
    isOther: true,
    labels: Object.fromEntries(languages.map((l) => [l, label(l, "other")])),
  };
  return updateQuestion(c, key, { allowOther: true, options: [...regular, other] });
}

/* ------------------------------ logic ------------------------------ */

export function setRules(c: Content, key: string, rules: LogicRuleDef[]): Content {
  return updateQuestion(c, key, { rules });
}

export function setDisplay(c: Content, key: string, group: ConditionGroup | null): Content {
  return updateQuestion(c, key, { displayConditions: group });
}

/** The question text in `language`, falling back to the default language. */
export function questionTitle(q: QuestionDef, language: string, defaultLanguage: string) {
  return q.texts[language]?.text || q.texts[defaultLanguage]?.text || "";
}

export function setStyle(c: Content, style: SurveyStyle): Content {
  return { ...c, style };
}

/** Starts (or stops) a new web page at this question. */
export function setPageBreak(c: Content, key: string, on: boolean): Content {
  return updateQuestion(c, key, { newPage: on });
}

/**
 * Changes a question's type, keeping its text. Options are kept between the two
 * choice types; other type-specific settings reset to the new type's defaults.
 * The question's own rules are kept only when they still make sense
 * (choice ↔ choice, or rules that don't look at the answer).
 */
export function changeType(c: Content, key: string, type: QuestionType, languages: string[]): Content {
  const q = c.questions.find((x) => x.key === key);
  if (!q || q.type === type) return c;
  const fresh = newQuestion(type, languages, []);
  const bothChoice = CHOICE_TYPES.includes(q.type) && CHOICE_TYPES.includes(type);
  const bothGrid = GRID_TYPES.includes(q.type) && GRID_TYPES.includes(type);
  // Options carry over between choice types and grids (they become a grid's columns).
  const keepOptions = (CHOICE_TYPES.includes(q.type) || GRID_TYPES.includes(q.type)) && (CHOICE_TYPES.includes(type) || GRID_TYPES.includes(type));
  // Only multiple choice and checkboxes have "Other (please say)".
  const otherAllowed = type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE";
  const options = keepOptions ? q.options.filter((o) => otherAllowed || !o.isOther) : fresh.options;
  const texts = Object.fromEntries(
    Object.entries(q.texts).map(([lang, tx]) => [
      lang,
      { text: tx.text, helpText: tx.helpText, ...(type === "NPS" ? { lowLabel: fresh.texts[lang]?.lowLabel, highLabel: fresh.texts[lang]?.highLabel } : {}) },
    ]),
  );
  const answerFree = (r: LogicRuleDef) => r.conditions.every((x) => !(x.source === "answer" && x.questionKey === key));
  return {
    ...c,
    questions: c.questions.map((x) =>
      x.key === key
        ? {
            ...fresh,
            key,
            isRequired: q.isRequired,
            newPage: q.newPage,
            icon: q.icon,
            texts,
            options,
            ...(GRID_TYPES.includes(type) ? { rows: bothGrid ? q.rows : fresh.rows } : { rows: undefined }),
            allowOther: bothChoice && otherAllowed ? q.allowOther : false,
            rules: bothChoice ? q.rules : q.rules.filter(answerFree),
            displayConditions: q.displayConditions,
          }
        : x,
    ),
  };
}
