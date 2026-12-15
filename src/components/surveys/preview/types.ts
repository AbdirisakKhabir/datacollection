import type { AnswerValue, PathReason, QuestionType, SurveyFont, TextSize } from "@/server/survey-engine";

export type PreviewChannel = "WEB" | "SMS" | "USSD";

export interface WebQuestion {
  key: string;
  number: number;
  total: number;
  type: QuestionType;
  isRequired: boolean;
  text: string;
  helpText: string;
  lowLabel: string;
  highLabel: string;
  yesLabel: string;
  noLabel: string;
  icon: string | null;
  minValue: number | null;
  maxValue: number | null;
  maxLength: number | null;
  minSelections: number | null;
  maxSelections: number | null;
  options: { key: string; label: string; icon: string | null; isOther: boolean }[];
}

export interface Rendered {
  text: string;
  length: number;
  smsParts: number | null;
  smsEncoding: string | null;
  pageCount: number;
}

export interface PathStep {
  from: string | null;
  to: string | null;
  reason: PathReason;
  notShown: string[];
  answer?: AnswerValue | null;
}

export type PreviewResponse = {
  versionId: string;
  answers: Record<string, unknown>;
  style: { fontFamily: SurveyFont; textSize: TextSize } | null;
} & (
  | {
      kind: "question" | "retry" | "add_another";
      key: string;
      page: number;
      rendered: Rendered;
      question: WebQuestion;
      intro?: string | null;
      step?: PathStep;
      retryMessage?: string;
      ussdSelections: string[];
      ussdStage: "menu" | "add_another";
    }
  | { kind: "end"; step: PathStep; thankYou: string }
);

export interface ChatMessage {
  from: "telesom" | "you";
  text: string;
  length?: number;
  parts?: number | null;
}

export interface Session {
  answers: Record<string, unknown>;
  currentKey: string | null;
  page: number;
  ussdSelections: string[];
  ussdStage: "menu" | "add_another";
  path: PathStep[];
  messages: ChatMessage[];
  last: PreviewResponse | null;
  error: string | null;
  ended: boolean;
}

export const emptySession = (): Session => ({
  answers: {},
  currentKey: null,
  page: 0,
  ussdSelections: [],
  ussdStage: "menu",
  path: [],
  messages: [],
  last: null,
  error: null,
  ended: false,
});
