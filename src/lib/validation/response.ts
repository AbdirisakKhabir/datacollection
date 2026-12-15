import { z } from "zod";
import { paginationSchema } from "./common";

export const RESPONSE_STATUSES = ["IN_PROGRESS", "COMPLETED", "ABANDONED", "SCREENED_OUT"] as const;
export const QUALITY_STATUSES = ["OK", "FLAGGED", "APPROVED", "REJECTED"] as const;
export const RESPONSE_CHANNELS = ["WEB", "SMS", "USSD", "FIELD", "WHATSAPP", "IVR"] as const;

const optionalId = z.string().max(40).optional().catch(undefined);
const optionalDate = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? undefined : v),
  z.coerce.date().optional().catch(undefined),
);

/** Filters shared by the list, the summary and the export. */
export const responseFilterSchema = z.object({
  surveyId: optionalId,
  status: z.enum(RESPONSE_STATUSES).optional().catch(undefined),
  quality: z.enum(QUALITY_STATUSES).optional().catch(undefined),
  channel: z.enum(RESPONSE_CHANNELS).optional().catch(undefined),
  regionId: optionalId,
  shareLinkId: optionalId,
  /** Field agent who collected the response. */
  agentId: optionalId,
  assignmentId: optionalId,
  dateFrom: optionalDate,
  dateTo: optionalDate,
  /** R-000123, or part of a phone number. */
  search: z.string().trim().max(40).optional().catch(undefined),
  /** Quality flag code (TOO_FAST, DUPLICATE_PHONE…). */
  flag: z.string().max(30).regex(/^[A-Z_]+$/).optional().catch(undefined),
  /** "1" includes test responses (hidden by default). */
  includeTest: z.enum(["1"]).optional().catch(undefined),
});

export const responseListQuerySchema = paginationSchema.merge(responseFilterSchema).extend({
  sort: z.enum(["startedAt", "completedAt", "durationSeconds", "number"]).catch("startedAt"),
  dir: z.enum(["asc", "desc"]).catch("desc"),
});

export const responseExportQuerySchema = responseFilterSchema.extend({
  format: z.enum(["xlsx", "csv"]).catch("xlsx"),
  /** "values" (option values) or "labels" (option labels as written in the survey). */
  labels: z.string().max(10).catch("values"),
});

export const updateResponseSchema = z.object({
  notes: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(2000, "notesLength").nullable().optional()),
  isTest: z.boolean().optional(),
});

export type ResponseFilter = z.output<typeof responseFilterSchema>;
export type ResponseListQuery = z.output<typeof responseListQuerySchema>;
export type ResponseExportQuery = z.output<typeof responseExportQuerySchema>;
export type UpdateResponseData = z.output<typeof updateResponseSchema>;

export const reviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().trim().max(255, "reasonLength").nullable().optional()),
});

export const bulkReviewSchema = reviewSchema.extend({
  ids: z.array(z.string().max(40)).min(1, "selectResponses").max(100, "tooManyResponses"),
});

export type ReviewData = z.output<typeof reviewSchema>;
