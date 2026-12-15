/** Result shapes shared by the analytics API, charts and reports (client-safe). */
import type { QuestionType } from "@/server/survey-engine/types";

export interface OptionCount {
  key: string;
  label: string;
  count: number;
  /** Of the answered base (respondents for multiple choice); null when no answers. */
  pct: number | null;
  isOther?: boolean;
}

export interface ValueCount {
  value: number;
  count: number;
  pct: number | null;
}

export interface NpsScore {
  score: number;
  promoters: number;
  passives: number;
  detractors: number;
  promotersPct: number;
  passivesPct: number;
  detractorsPct: number;
  n: number;
}

export interface QuestionResult {
  key: string;
  no: number;
  type: QuestionType;
  text: string;
  /** Not in the current version any more. */
  removed: boolean;
  /** Options changed between versions. */
  optionChange: { version: number; missingInOlder: string[] } | null;
  answered: number;
  skipped: number;
  smallSample: boolean;
  options?: OptionCount[];
  distribution?: ValueCount[];
  average?: number | null;
  median?: number | null;
  min?: number | null;
  max?: number | null;
  csat?: number | null;
  nps?: NpsScore | null;
  histogram?: { from: number; to: number; count: number }[];
  otherCount?: number;
  latestTexts?: { text: string; at: string; responseId: string }[];
  /** Low / high labels for ratings and NPS. */
  lowLabel?: string;
  highLabel?: string;
  /** Grids: one row of column counts per grid row (% of people who answered the question). */
  grid?: { columns: { key: string; label: string }[]; rows: { key: string; label: string; counts: number[]; pcts: (number | null)[] }[] };
}

export interface SeriesPoint {
  label: string;
  count: number;
}

export interface ScoreCard {
  key: string;
  text: string;
  value: number | null;
  n: number;
}

export interface SummaryResult {
  completed: number;
  started: number;
  completionRate: number | null;
  medianSeconds: number | null;
  flagged: number;
  quotas: { region: string; target: number; achieved: number }[];
  responseLimit: number | null;
  overTime: SeriesPoint[];
  overTimeUnit: "day" | "week";
  byRegion: SeriesPoint[];
  bySource: SeriesPoint[];
  npsQuestions: { key: string; text: string }[];
  csatQuestions: { key: string; text: string }[];
  nps: (NpsScore & { key: string }) | null;
  csat: (ScoreCard & { average: number | null }) | null;
  findings: string[];
}

export interface CrosstabResult {
  rowKey: string;
  rowText: string;
  columnLabel: string;
  rows: { key: string; label: string }[];
  columns: { key: string; label: string }[];
  /** counts[row][column] */
  counts: number[][];
  rowTotals: number[];
  columnTotals: number[];
  /** Respondents per column (the base of column % for multiple choice). */
  columnBases: number[];
  total: number;
  multi: boolean;
  /** Average (rating) or NPS per column. */
  scoreRow: { label: string; values: (number | null)[] } | null;
}

export interface CompareSide {
  label: string;
  completed: number;
  questions: QuestionResult[];
}

export interface CompareResult {
  a: CompareSide;
  b: CompareSide;
}

export interface TextAnswer {
  responseId: string;
  ref: string;
  text: string;
  region: string | null;
  language: string;
  at: string;
}

/** Questions whose answers are free text (Text answers tab, latest answers, text sections in reports). */
export const TEXT_RESULT_TYPES: readonly string[] = ["TEXT", "PARAGRAPH", "DATE", "TIME"];
/** Questions that can be the rows of a crosstab. */
export const CROSSTAB_ROW_TYPES: readonly string[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO", "RATING", "NPS"];
/** Questions that can be the columns of a crosstab (one answer each). */
export const CROSSTAB_COLUMN_TYPES: readonly string[] = ["SINGLE_CHOICE", "DROPDOWN", "YES_NO", "RATING", "NPS"];
/** Questions shown side by side in Compare (choices and numbers). */
export const COMPARE_TYPES: readonly string[] = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO", "RATING", "NPS", "NUMBER", "LINEAR_SCALE", "CHOICE_GRID", "CHECKBOX_GRID"];
