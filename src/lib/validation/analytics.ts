import { z } from "zod";
import { SHARE_SOURCES } from "./share-link";
import { RESPONSE_CHANNELS } from "./response";

export const RELATIVE_RANGES = ["today", "last7", "last30", "thisMonth", "lastMonth", "surveyToDate"] as const;
export type RelativeRange = (typeof RELATIVE_RANGES)[number];

/** "a,b" (query string) or ["a","b"] (JSON body) → string[]. */
const list = <T extends z.ZodType<string>>(item: T) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((x) => x.trim()).filter(Boolean) : Array.isArray(v) ? v : []),
    z.array(item).max(50),
  ).catch([]);

const optionalDate = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? undefined : v),
  z.coerce.date().optional().catch(undefined),
);
const flag = z.preprocess((v) => v === true || v === "1" || v === "true", z.boolean()).catch(false);

/**
 * The one filter shape for the dashboard, results, cross-tabs, comparisons,
 * exports and saved reports (spec §12.1).
 */
export const analyticsFilterSchema = z.object({
  dateFrom: optionalDate,
  dateTo: optionalDate,
  relativeRange: z.enum(RELATIVE_RANGES).optional().catch(undefined),
  regionIds: list(z.string().max(40)),
  customerType: z.enum(["prepaid", "postpaid"]).optional().catch(undefined),
  language: z.string().max(10).optional().catch(undefined),
  shareLinkIds: list(z.string().max(40)),
  sources: list(z.enum(SHARE_SOURCES)),
  channels: list(z.enum(RESPONSE_CHANNELS)),
  /** Field agents (users who collected the response). */
  agentIds: list(z.string().max(40)),
  versionIds: list(z.string().max(40)),
  excludeFlagged: flag,
  includePartial: flag,
});

export type AnalyticsFilter = z.output<typeof analyticsFilterSchema>;
export type AnalyticsFilterInput = z.input<typeof analyticsFilterSchema>;

export const EMPTY_FILTER: AnalyticsFilter = analyticsFilterSchema.parse({});

/** Dashboard filters (spec §4.1). */
export const DASHBOARD_RANGES = ["today", "last7", "last30", "thisMonth", "lastMonth", "custom"] as const;
export const dashboardQuerySchema = z.object({
  range: z.enum(DASHBOARD_RANGES).catch("last30"),
  from: optionalDate,
  to: optionalDate,
  categoryId: z.string().max(40).optional().catch(undefined),
  regionId: z.string().max(40).optional().catch(undefined),
});
export type DashboardQuery = z.output<typeof dashboardQuerySchema>;

/** Respondent fields a cross-tab can split by (spec §6). */
export const CROSSTAB_FIELDS = ["region", "customerType", "source", "channel", "agent", "month"] as const;
export type CrosstabField = (typeof CROSSTAB_FIELDS)[number];

export const crosstabSchema = z.object({
  rowKey: z.string().max(60),
  column: z.union([z.object({ kind: z.literal("question"), key: z.string().max(60) }), z.object({ kind: z.literal("field"), field: z.enum(CROSSTAB_FIELDS) })]),
  filters: analyticsFilterSchema.default(EMPTY_FILTER),
  language: z.string().max(10).optional(),
});
export type CrosstabInput = z.output<typeof crosstabSchema>;

export const COMPARE_BY = ["period", "region", "customerType", "source", "version"] as const;
export const compareSchema = z.object({
  by: z.enum(COMPARE_BY),
  /** period: {dateFrom,dateTo}; region: regionId; customerType; source; version: versionId. */
  a: z.object({ value: z.string().max(40).optional(), dateFrom: optionalDate, dateTo: optionalDate }),
  b: z.object({ value: z.string().max(40).optional(), dateFrom: optionalDate, dateTo: optionalDate }),
  filters: analyticsFilterSchema.default(EMPTY_FILTER),
  language: z.string().max(10).optional(),
});
export type CompareInput = z.output<typeof compareSchema>;

export const textQuerySchema = analyticsFilterSchema.extend({
  search: z.string().trim().max(100).optional().catch(undefined),
  word: z.string().trim().max(40).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
  /** "other": the "Other" texts of a choice question. */
  other: flag,
});
export type TextQuery = z.output<typeof textQuerySchema>;

/** Primary analysis report: everything collected, across surveys. */
export const PRIMARY_QUALITY = ["all", "excludeFlagged"] as const;
export const primaryAnalysisQuerySchema = z.object({
  range: z.enum(DASHBOARD_RANGES).catch("last30"),
  from: optionalDate,
  to: optionalDate,
  surveyId: z.string().max(40).optional().catch(undefined),
  categoryId: z.string().max(40).optional().catch(undefined),
  regionId: z.string().max(40).optional().catch(undefined),
  channel: z.enum(RESPONSE_CHANNELS).optional().catch(undefined),
  agentId: z.string().max(40).optional().catch(undefined),
  quality: z.enum(PRIMARY_QUALITY).catch("all"),
});
export type PrimaryAnalysisQuery = z.output<typeof primaryAnalysisQuerySchema>;
