import type { SurveyInsights } from "@/server/analytics/insights";

export type Insights = SurveyInsights;
export type InsightsDriver = Insights["drivers"][number];

export const INSIGHTS_KEYS = [
  "surveyId",
  "range",
  "from",
  "to",
  "target",
  "option",
  "excludeFlagged",
] as const;
export const INSIGHTS_RANGES = [
  "last7",
  "last30",
  "thisMonth",
  "lastMonth",
  "custom",
] as const;

/** Signed score: "+32", "−8". */
export const signed = (v: number) =>
  v > 0 ? `+${Math.round(v)}` : v < 0 ? `−${Math.abs(Math.round(v))}` : "0";

/** Formats a score for its kind: NPS signed, shares as %, averages as numbers. */
export function formatScore(metric: string, v: number) {
  if (metric === "nps") return signed(v);
  if (metric === "mean") return String(Math.round(v * 10) / 10);
  return `${Math.round(v)}%`;
}

/** Red / green limits for the gauge, in the score's own units. */
export function scoreBands(metric: string) {
  return metric === "nps"
    ? { red: 0, green: 30 }
    : metric === "mean"
      ? undefined
      : { red: 50, green: 75 };
}
