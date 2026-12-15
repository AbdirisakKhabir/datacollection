/**
 * Survey engine types. The engine is pure TypeScript (no database, no React)
 * so the builder, the preview, the SMS/USSD gateway (Phase 3) and the field
 * app (Phase 6) all behave the same way.
 */

export const QUESTION_TYPES = [
  "SINGLE_CHOICE",
  "MULTIPLE_CHOICE",
  "TEXT",
  "NUMBER",
  "RATING",
  "NPS",
  "YES_NO",
  "PARAGRAPH",
  "DROPDOWN",
  "FILE_UPLOAD",
  "LINEAR_SCALE",
  "CHOICE_GRID",
  "CHECKBOX_GRID",
  "DATE",
  "TIME",
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** The builder's type menu, in groups (like Google Forms). */
export const QUESTION_TYPE_GROUPS: QuestionType[][] = [
  ["TEXT", "PARAGRAPH", "NUMBER"],
  ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO"],
  ["FILE_UPLOAD"],
  ["LINEAR_SCALE", "RATING", "NPS"],
  ["CHOICE_GRID", "CHECKBOX_GRID"],
  ["DATE", "TIME"],
];

export const CHANNELS = ["WEB", "SMS", "USSD", "FIELD", "WHATSAPP", "IVR"] as const;
export type Channel = (typeof CHANNELS)[number];

/** Channels that are selectable but not yet checked strictly. */
export const COMING_SOON_CHANNELS: Channel[] = ["WHATSAPP", "IVR"];

/** Types answered by picking from the question's options. */
export const CHOICE_TYPES: QuestionType[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"];
/** Choice types with exactly one answer (an option key). */
export const SINGLE_PICK_TYPES: QuestionType[] = ["SINGLE_CHOICE", "DROPDOWN"];
/** Numeric answers on a fixed scale. */
export const SCALE_TYPES: QuestionType[] = ["RATING", "NPS", "LINEAR_SCALE"];
/** Free-text answers. */
export const TEXT_TYPES: QuestionType[] = ["TEXT", "PARAGRAPH"];
/** Rows × columns; the answer is a list of "row:column" pairs. */
export const GRID_TYPES: QuestionType[] = ["CHOICE_GRID", "CHECKBOX_GRID"];
/** Types that only the web form and the field app can show (no SMS, USSD, IVR, WhatsApp). */
export const SCREEN_ONLY_TYPES: QuestionType[] = ["FILE_UPLOAD", "CHOICE_GRID", "CHECKBOX_GRID"];

/** Grid answer part: "row_key:column_key". */
export const gridCell = (row: string, column: string) => `${row}:${column}`;
export function splitGridCell(cell: string): { row: string; column: string } {
  const i = cell.indexOf(":");
  return { row: cell.slice(0, i), column: cell.slice(i + 1) };
}

export type AnswerOperator =
  | "is"
  | "is_not"
  | "includes"
  | "not_includes"
  | "eq"
  | "neq"
  | "gt"
  | "lt"
  | "between"
  | "answered"
  | "skipped"
  | "empty";

export type RespondentField = "region" | "customer_type" | "language" | "channel";
export type RespondentOperator = "is" | "is_not" | "one_of";

export type Condition =
  | {
      source: "answer";
      questionKey: string;
      operator: AnswerOperator;
      value?: string | number | string[];
      value2?: number;
    }
  | {
      source: "respondent";
      field: RespondentField;
      operator: RespondentOperator;
      value: string | string[];
    };

export type MatchMode = "ALL" | "ANY";

export interface ConditionGroup {
  match: MatchMode;
  conditions: Condition[];
}

export interface LogicRuleDef {
  match: MatchMode;
  conditions: Condition[];
  action: "GO_TO" | "END";
  /** Question key (for GO_TO). */
  targetKey?: string | null;
}

export interface QuestionText {
  text: string;
  helpText?: string | null;
  /** Rating/NPS low-end label, or the "Yes" label. */
  lowLabel?: string | null;
  /** Rating/NPS high-end label, or the "No" label. */
  highLabel?: string | null;
}

export interface OptionDef {
  key: string;
  value: string;
  icon?: string | null;
  isOther: boolean;
  /** Label per language. */
  labels: Record<string, string>;
}

export interface QuestionDef {
  key: string;
  type: QuestionType;
  isRequired: boolean;
  /** Web form: this question starts a new page. */
  newPage?: boolean;
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  minSelections?: number | null;
  maxSelections?: number | null;
  allowOther: boolean;
  icon?: string | null;
  displayConditions?: ConditionGroup | null;
  /** Text per language. */
  texts: Record<string, QuestionText>;
  /** Options; for grids, the columns. */
  options: OptionDef[];
  /** Grid rows (empty for other types). */
  rows?: OptionDef[];
  rules: LogicRuleDef[];
}

export interface SurveyTexts {
  intro?: string | null;
  thankYou?: string | null;
  retry?: string | null;
  /** Consent shown on the web intro screen with "I agree" (empty = none). */
  consent?: string | null;
}

export interface SurveyDefinition {
  versionId: string;
  /** Web form look (font, text size). */
  style?: import("./formatting").SurveyStyle | null;
  defaultLanguage: string;
  languages: string[];
  /** Survey texts per language. */
  texts: Record<string, SurveyTexts>;
  /** In order. */
  questions: QuestionDef[];
}

export interface RespondentContext {
  region?: string;
  customerType?: "prepaid" | "postpaid";
  language: string;
  channel: Channel;
}

/**
 * Option key, option keys, number, free text, or "yes"/"no".
 * Date "YYYY-MM-DD", time "HH:MM", grid ["row:column", …], file upload [file id, …].
 */
export type AnswerValue = string | number | string[];
export type AnswerEntry = AnswerValue | { status: "skipped" | "not_shown" };
export type Answers = Record<string, AnswerEntry>;

export type NextResult = (
  | { type: "question"; key: string }
  | { type: "end" }
) & {
  /** Questions passed over because their display condition was false. */
  notShown: string[];
  /** Why we arrived here (for the preview's path panel). */
  reason: PathReason;
};

export type PathReason =
  | { kind: "start" }
  | { kind: "default"; from: string }
  | { kind: "rule"; from: string; ruleIndex: number; action: "GO_TO" | "END"; targetKey?: string | null }
  | { kind: "last"; from: string };

export type IssueCode =
  // errors
  | "no_questions"
  | "too_many_questions"
  | "duplicate_key"
  | "missing_text"
  | "too_few_options"
  | "too_many_options"
  | "duplicate_option_label"
  | "selections_min_gt_max"
  | "selections_max_gt_options"
  | "number_min_gt_max"
  | "rule_backwards"
  | "rule_missing_target"
  | "condition_forward_ref"
  | "condition_missing_question"
  | "no_channel"
  | "ussd_too_long"
  | "ivr_unsupported_type"
  | "channel_unsupported_type"
  | "too_few_rows"
  | "too_many_rows"
  | "scale_invalid"
  | "files_invalid"
  | "end_before_start"
  | "end_in_past"
  | "no_regions_selected"
  | "quota_region_not_targeted"
  // warnings
  | "sms_multipart"
  | "ussd_paged"
  | "unreachable"
  | "no_intro"
  | "no_thank_you"
  | "quotas_exceed_limit"
  | "long_survey";

export interface Issue {
  code: IssueCode;
  severity: "error" | "warning";
  questionKey?: string;
  language?: string;
  channel?: Channel;
  /** Values for the message, e.g. { parts: 2 }. */
  params?: Record<string, string | number>;
}

export interface ValidationResult {
  errors: Issue[];
  warnings: Issue[];
}
