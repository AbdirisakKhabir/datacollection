import type { QuestionType } from "@/server/survey-engine/types";

/** What the results page knows about the survey (from the server page). */
export interface ResultsMeta {
  surveyId: string;
  code: string;
  title: string;
  status: string;
  defaultLanguage: string;
  questions: { key: string; type: QuestionType; texts: Record<string, string>; removed: boolean; hasOther: boolean }[];
  regions: { id: string; name: string }[];
  links: { id: string; name: string; source: string }[];
  versions: { id: string; versionNo: number }[];
  /** Field agents who collected responses to this survey. */
  agents: { id: string; name: string }[];
  canExport: boolean;
  canViewResponses: boolean;
  canViewQuality: boolean;
}

export type ResultsTab = "summary" | "questions" | "crosstab" | "compare" | "text";
