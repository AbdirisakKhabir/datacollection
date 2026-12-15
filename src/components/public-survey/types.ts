import type { PublicSurveyInfo } from "@/server/public-survey";
import type { PageStep, Step } from "@/server/services/response-recorder";

export type { PageStep, PublicSurveyInfo, Step };

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  message?: string;
  errors?: Record<string, string[]>;
}
