export interface ReportSurvey {
  id: string;
  code: string;
  title: string;
  status: string;
  category: string | null;
}

export const SURVEY_REPORT_KEYS = ["surveyId", "range", "from", "to"] as const;
export const SURVEY_REPORT_RANGES = ["today", "last7", "last30", "thisMonth", "lastMonth", "custom"] as const;
