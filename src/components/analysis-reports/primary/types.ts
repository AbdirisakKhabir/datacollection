export type { PrimaryAnalysis } from "@/server/analytics/primary";

export interface PrimaryOptions {
  surveys: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  regions: { id: string; name: string }[];
  agents: { id: string; name: string }[];
}

export const PRIMARY_KEYS = ["range", "from", "to", "surveyId", "categoryId", "regionId", "channel", "agentId", "quality"] as const;
export type PrimaryFilters = Record<(typeof PRIMARY_KEYS)[number], string>;
