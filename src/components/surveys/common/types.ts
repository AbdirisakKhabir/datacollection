import type { Channel, QuestionDef, SurveyDefinition } from "@/server/survey-engine";

/** Client-side shapes of the survey API (dates are ISO strings). */
export type SurveyStatus = "DRAFT" | "SCHEDULED" | "LIVE" | "PAUSED" | "CLOSED" | "ARCHIVED";

export interface SurveyListRow {
  id: string;
  code: string;
  title: string;
  category: CategoryRef | null;
  status: SurveyStatus;
  channels: Channel[];
  languages: string[];
  startAt: string | null;
  endAt: string | null;
  versionNo: number | null;
  hasDraft: boolean;
  wasEverPublished: boolean;
  owner: { id: string; name: string };
  updatedAt: string;
}

export interface SurveyListResponse {
  data: SurveyListRow[];
  meta: { page: number; perPage: number; total: number; lastPage: number };
  counts: Record<SurveyStatus | "ALL", number>;
}

export interface CategoryRef {
  id: string;
  name: string;
}

export interface CategoryOption extends CategoryRef {
  isActive: boolean;
}

export interface RegionRef {
  id: string;
  name: string;
  code: string;
}

export interface SurveySummary {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: CategoryRef | null;
  status: SurveyStatus;
  statusBeforeArchive: SurveyStatus | null;
  defaultLanguage: string;
  languages: string[];
  channels: Channel[];
  regionTarget: "ALL" | "SELECTED";
  regions: RegionRef[];
  quotas: { regionId: string; region: RegionRef; target: number; achieved: number }[];
  startAt: string | null;
  endAt: string | null;
  responseLimit: number | null;
  minCompletionSeconds: number | null;
  allowMultipleAnswers: boolean;
  askRegion: "OFF" | "OPTIONAL" | "REQUIRED";
  askCustomerType: "OFF" | "OPTIONAL" | "REQUIRED";
  askPhone: "OFF" | "OPTIONAL" | "REQUIRED";
  showBackButton: boolean;
  botCheck: boolean;
  abandonAfterHours: number;
  completedCount: number;
  wasEverPublished: boolean;
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  currentVersion: {
    id: string;
    versionNo: number;
    publishedAt: string | null;
    publishedBy: { id: string; name: string } | null;
    changeNote: string | null;
    questionCount: number;
  } | null;
  draft: { id: string; versionNo: number; revision: number; updatedAt: string } | null;
}

export interface DraftTree extends SurveyDefinition {
  surveyId: string;
  versionNo: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED";
  revision: number;
  publishedAt: string | null;
  changeNote: string | null;
  readOnly: boolean;
}

export type { Channel, QuestionDef };
