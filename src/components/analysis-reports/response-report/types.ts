export type { ResponseReport } from "@/server/services/response-report";

export interface BreakdownRow {
  key: string | null;
  count: number;
  completed: number;
  pct: number | null;
}

export type { SummaryQuestion } from "@/server/services/response-summary";
