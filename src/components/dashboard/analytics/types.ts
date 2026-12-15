import type { SeriesPoint } from "@/lib/analytics-types";

export interface Overview {
  liveSurveys: number;
  completed: number;
  completedChange: number | null;
  completionRate: number | null;
  completionRateChange: number | null;
  medianSeconds: number | null;
  medianChange: number | null;
  flagged: number;
  days: number | null;
}

export interface Charts {
  overTime: SeriesPoint[];
  overTimeUnit: "day" | "week";
  byRegion: SeriesPoint[];
  bySource: SeriesPoint[];
}

export interface LiveSurvey {
  id: string;
  code: string;
  title: string;
  completed: number;
  target: number | null;
  completionRate: number | null;
  nps: number | null;
  npsN: number;
  endAt: string | null;
}

export interface Surveys {
  live: LiveSurvey[];
  closed: { id: string; code: string; title: string; completed: number; closedAt: string }[];
}
