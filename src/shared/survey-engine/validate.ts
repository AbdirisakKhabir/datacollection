import { LIMITS } from "./limits";
import { renderQuestion } from "./render-channel";
import type { Channel, Condition, Issue, QuestionDef, SurveyDefinition, ValidationResult } from "./types";
import { CHOICE_TYPES, COMING_SOON_CHANNELS, GRID_TYPES, SCREEN_ONLY_TYPES } from "./types";

/** Survey-level settings checked together with the definition. */
export interface SurveySettingsForValidation {
  channels: Channel[];
  startAt?: Date | string | null;
  endAt?: Date | string | null;
  regionTarget?: "ALL" | "SELECTED";
  regionIds?: string[];
  quotas?: { regionId: string; target: number }[];
  responseLimit?: number | null;
  /** For tests; defaults to now. */
  now?: Date;
  /** Skip date checks for an already-published survey's schedule. */
  skipPastEndCheck?: boolean;
}

function conditionKeys(conditions: Condition[]): string[] {
  return conditions.flatMap((c) => (c.source === "answer" ? [c.questionKey] : []));
}

/** Questions reachable from the first one through the default path and rules. */
export function reachableKeys(def: SurveyDefinition): Set<string> {
  const qs = def.questions;
  const index = new Map(qs.map((q, i) => [q.key, i]));
  const seen = new Set<string>();
  const stack = qs.length ? [0] : [];
  while (stack.length) {
    const i = stack.pop()!;
    const q = qs[i];
    if (!q || seen.has(q.key)) continue;
    seen.add(q.key);
    let fallsThrough = true;
    for (const rule of q.rules) {
      if (rule.action === "GO_TO" && rule.targetKey) {
        const t = index.get(rule.targetKey);
        if (t !== undefined && t > i) stack.push(t);
      }
      // A rule without conditions always matches: nothing after it runs.
      if (rule.conditions.length === 0) {
        fallsThrough = false;
        break;
      }
    }
    if (fallsThrough && i + 1 < qs.length) stack.push(i + 1);
  }
  return seen;
}

function checkTexts(def: SurveyDefinition, q: QuestionDef, issues: Issue[]) {
  for (const language of def.languages) {
    const t = q.texts[language];
    if (!t?.text?.trim()) {
      issues.push({ code: "missing_text", severity: "error", questionKey: q.key, language, params: { field: "text" } });
    }
    // Translations are required for any field the default language fills in.
    const base = q.texts[def.defaultLanguage];
    for (const field of ["helpText", "lowLabel", "highLabel"] as const) {
      if (base?.[field]?.trim() && !t?.[field]?.trim()) {
        issues.push({ code: "missing_text", severity: "error", questionKey: q.key, language, params: { field } });
      }
    }
    if (GRID_TYPES.includes(q.type)) {
      (q.rows ?? []).forEach((r, i) => {
        if (!r.labels[language]?.trim()) {
          issues.push({ code: "missing_text", severity: "error", questionKey: q.key, language, params: { field: "row", option: i + 1 } });
        }
      });
    }
    if (CHOICE_TYPES.includes(q.type) || GRID_TYPES.includes(q.type)) {
      q.options.forEach((o, i) => {
        if (!o.labels[language]?.trim()) {
          issues.push({
            code: "missing_text",
            severity: "error",
            questionKey: q.key,
            language,
            params: { field: "option", option: i + 1 },
          });
        }
      });
    }
  }
}

function checkQuestion(q: QuestionDef, def: SurveyDefinition, issues: Issue[]) {
  if (CHOICE_TYPES.includes(q.type)) {
    if (q.options.length < LIMITS.MIN_CHOICE_OPTIONS) {
      issues.push({ code: "too_few_options", severity: "error", questionKey: q.key });
    }
    if (q.options.length > LIMITS.MAX_OPTIONS) {
      issues.push({ code: "too_many_options", severity: "error", questionKey: q.key, params: { max: LIMITS.MAX_OPTIONS } });
    }
    for (const language of def.languages) {
      const labels = q.options.map((o) => o.labels[language]?.trim().toLowerCase()).filter(Boolean);
      if (new Set(labels).size !== labels.length) {
        issues.push({ code: "duplicate_option_label", severity: "error", questionKey: q.key, language });
      }
    }
  }
  if (q.type === "MULTIPLE_CHOICE") {
    const min = q.minSelections ?? 1;
    const max = q.maxSelections ?? q.options.length;
    if (min > max) issues.push({ code: "selections_min_gt_max", severity: "error", questionKey: q.key });
    if (q.maxSelections != null && q.maxSelections > q.options.length) {
      issues.push({ code: "selections_max_gt_options", severity: "error", questionKey: q.key });
    }
  }
  if (GRID_TYPES.includes(q.type)) {
    const rows = q.rows ?? [];
    if (rows.length < 1) issues.push({ code: "too_few_rows", severity: "error", questionKey: q.key });
    if (rows.length > LIMITS.MAX_ROWS) issues.push({ code: "too_many_rows", severity: "error", questionKey: q.key, params: { max: LIMITS.MAX_ROWS } });
    if (q.options.length < LIMITS.MIN_CHOICE_OPTIONS) issues.push({ code: "too_few_options", severity: "error", questionKey: q.key });
    if (q.options.length > LIMITS.MAX_OPTIONS) {
      issues.push({ code: "too_many_options", severity: "error", questionKey: q.key, params: { max: LIMITS.MAX_OPTIONS } });
    }
  }
  if (q.type === "LINEAR_SCALE") {
    const min = q.minValue ?? LIMITS.SCALE_DEFAULT_MIN;
    const max = q.maxValue ?? LIMITS.SCALE_DEFAULT_MAX;
    if (![0, 1].includes(min) || max < 2 || max > LIMITS.SCALE_MAX_TOP) {
      issues.push({ code: "scale_invalid", severity: "error", questionKey: q.key, params: { top: LIMITS.SCALE_MAX_TOP } });
    }
  }
  if (q.type === "FILE_UPLOAD") {
    const n = q.maxSelections ?? 1;
    if (n < 1 || n > LIMITS.MAX_FILES) issues.push({ code: "files_invalid", severity: "error", questionKey: q.key, params: { max: LIMITS.MAX_FILES } });
  }
  if (q.type === "NUMBER" && q.minValue != null && q.maxValue != null && q.minValue > q.maxValue) {
    issues.push({ code: "number_min_gt_max", severity: "error", questionKey: q.key });
  }
}

function checkLogic(def: SurveyDefinition, issues: Issue[]) {
  const index = new Map(def.questions.map((q, i) => [q.key, i]));
  def.questions.forEach((q, i) => {
    const refs = [
      ...q.rules.flatMap((r) => conditionKeys(r.conditions)),
      ...conditionKeys(q.displayConditions?.conditions ?? []),
    ];
    for (const key of refs) {
      const at = index.get(key);
      if (at === undefined) {
        issues.push({ code: "condition_missing_question", severity: "error", questionKey: q.key, params: { target: key } });
      } else if (at > i) {
        issues.push({ code: "condition_forward_ref", severity: "error", questionKey: q.key, params: { target: key } });
      }
    }
    // Display conditions may only look at earlier questions, not this one.
    for (const key of conditionKeys(q.displayConditions?.conditions ?? [])) {
      if (key === q.key) {
        issues.push({ code: "condition_forward_ref", severity: "error", questionKey: q.key, params: { target: key } });
      }
    }
    q.rules.forEach((rule, r) => {
      if (rule.action !== "GO_TO") return;
      const target = rule.targetKey ? index.get(rule.targetKey) : undefined;
      if (target === undefined) {
        issues.push({ code: "rule_missing_target", severity: "error", questionKey: q.key, params: { rule: r + 1 } });
      } else if (target <= i) {
        issues.push({
          code: "rule_backwards",
          severity: "error",
          questionKey: q.key,
          params: { rule: r + 1, target: rule.targetKey ?? "" },
        });
      }
    });
  });
}

function checkChannels(def: SurveyDefinition, channels: Channel[], issues: Issue[]) {
  const strict = channels.filter((c) => !COMING_SOON_CHANNELS.includes(c));
  for (const q of def.questions) {
    if (SCREEN_ONLY_TYPES.includes(q.type)) {
      // Files and grids can't be answered by text message or keypad.
      for (const channel of strict.filter((c) => c === "SMS" || c === "USSD" || c === "IVR" || c === "WHATSAPP")) {
        issues.push({ code: "channel_unsupported_type", severity: "error", questionKey: q.key, channel, params: { channel } });
      }
      continue;
    }
    if (!q.texts[def.defaultLanguage]?.text?.trim()) continue; // already an error
    for (const language of def.languages) {
      if (strict.includes("SMS")) {
        const r = renderQuestion(def, q.key, language, "SMS");
        if ((r.smsParts ?? 1) > 1) {
          issues.push({
            code: "sms_multipart",
            severity: "warning",
            questionKey: q.key,
            language,
            channel: "SMS",
            params: { parts: r.smsParts ?? 1, length: r.length },
          });
        }
      }
      if (strict.includes("USSD")) {
        const r = renderQuestion(def, q.key, language, "USSD");
        if (r.length > LIMITS.USSD_SCREEN) {
          issues.push({
            code: "ussd_too_long",
            severity: "error",
            questionKey: q.key,
            language,
            channel: "USSD",
            params: { length: r.length, max: LIMITS.USSD_SCREEN },
          });
        }
        if (r.pages && language === def.defaultLanguage) {
          issues.push({
            code: "ussd_paged",
            severity: "warning",
            questionKey: q.key,
            channel: "USSD",
            params: { pages: r.pages.length },
          });
        }
      }
    }
    if (channels.includes("IVR") && (q.type === "TEXT" || q.type === "PARAGRAPH" || q.type === "MULTIPLE_CHOICE")) {
      issues.push({ code: "ivr_unsupported_type", severity: "error", questionKey: q.key, channel: "IVR" });
    }
  }
}

/**
 * Checks a survey before publishing. Errors block publishing; warnings don't.
 */
export function validateSurvey(
  def: SurveyDefinition,
  settings: SurveySettingsForValidation | Channel[],
): ValidationResult {
  const s: SurveySettingsForValidation = Array.isArray(settings) ? { channels: settings } : settings;
  const issues: Issue[] = [];
  const now = s.now ?? new Date();

  if (def.questions.length === 0) issues.push({ code: "no_questions", severity: "error" });
  if (def.questions.length > LIMITS.MAX_QUESTIONS) {
    issues.push({ code: "too_many_questions", severity: "error", params: { max: LIMITS.MAX_QUESTIONS } });
  }

  const keys = def.questions.map((q) => q.key);
  for (const key of new Set(keys.filter((k, i) => keys.indexOf(k) !== i))) {
    issues.push({ code: "duplicate_key", severity: "error", questionKey: key });
  }

  for (const q of def.questions) {
    checkTexts(def, q, issues);
    checkQuestion(q, def, issues);
  }
  checkLogic(def, issues);

  if (s.channels.length === 0) issues.push({ code: "no_channel", severity: "error" });
  checkChannels(def, s.channels, issues);

  // Survey texts.
  const base = def.texts[def.defaultLanguage] ?? {};
  if (!base.intro?.trim()) issues.push({ code: "no_intro", severity: "warning" });
  if (!base.thankYou?.trim()) issues.push({ code: "no_thank_you", severity: "warning" });
  for (const language of def.languages) {
    if (language === def.defaultLanguage) continue;
    for (const field of ["intro", "thankYou", "retry", "consent"] as const) {
      if (base[field]?.trim() && !def.texts[language]?.[field]?.trim()) {
        issues.push({ code: "missing_text", severity: "error", language, params: { field } });
      }
    }
  }

  // Reachability.
  const reachable = reachableKeys(def);
  for (const q of def.questions) {
    if (!reachable.has(q.key)) issues.push({ code: "unreachable", severity: "warning", questionKey: q.key });
  }

  // Schedule.
  const start = s.startAt ? new Date(s.startAt) : null;
  const end = s.endAt ? new Date(s.endAt) : null;
  if (start && end && end <= start) issues.push({ code: "end_before_start", severity: "error" });
  else if (end && end <= now && !s.skipPastEndCheck) issues.push({ code: "end_in_past", severity: "error" });

  // Regions and quotas.
  if (s.regionTarget === "SELECTED" && (s.regionIds?.length ?? 0) === 0) {
    issues.push({ code: "no_regions_selected", severity: "error" });
  }
  if (s.regionTarget === "SELECTED") {
    for (const quota of s.quotas ?? []) {
      if (!s.regionIds?.includes(quota.regionId)) {
        issues.push({ code: "quota_region_not_targeted", severity: "error", params: { regionId: quota.regionId } });
      }
    }
  }
  const quotaTotal = (s.quotas ?? []).reduce((sum, q) => sum + q.target, 0);
  if (s.responseLimit != null && quotaTotal > s.responseLimit) {
    issues.push({
      code: "quotas_exceed_limit",
      severity: "warning",
      params: { total: quotaTotal, limit: s.responseLimit },
    });
  }

  if (
    def.questions.length > LIMITS.LONG_SURVEY_QUESTIONS &&
    (s.channels.includes("SMS") || s.channels.includes("USSD"))
  ) {
    issues.push({ code: "long_survey", severity: "warning", params: { count: def.questions.length } });
  }

  return {
    errors: issues.filter((i) => i.severity === "error"),
    warnings: issues.filter((i) => i.severity === "warning"),
  };
}
