import type { QuestionType } from "@/server/survey-engine/types";

export interface BuilderSurvey {
  id: string;
  code: string;
  title: string;
  defaultLanguage: string;
  questions: { key: string; type: QuestionType; texts: Record<string, string>; removed: boolean }[];
  regions: { id: string; name: string }[];
  versions: { id: string; versionNo: number }[];
}
