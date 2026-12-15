import { z } from "zod";
import { analyticsFilterSchema, COMPARE_BY, EMPTY_FILTER } from "./analytics";

export const SECTION_TYPES = ["cover", "summary", "overTime", "byRegion", "bySource", "question", "crosstab", "comparison", "texts", "method"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

/** One report section. Comments are plain text with **bold** and "- " bullets. */
export const sectionSchema = z.object({
  id: z.string().max(40),
  type: z.enum(SECTION_TYPES),
  questionKey: z.string().max(60).optional(),
  /** Cross-tab column: "field:region" or "q:<key>". */
  column: z.string().max(70).optional(),
  compare: z
    .object({ by: z.enum(COMPARE_BY), a: z.object({ value: z.string().max(40).optional(), dateFrom: z.string().max(30).optional(), dateTo: z.string().max(30).optional() }), b: z.object({ value: z.string().max(40).optional(), dateFrom: z.string().max(30).optional(), dateTo: z.string().max(30).optional() }) })
    .optional(),
  comment: z.string().max(3000, "commentLength").optional(),
});
export type ReportSection = z.output<typeof sectionSchema>;

export const reportSchema = z.object({
  title: z.string().trim().min(3, "reportTitleLength").max(150, "reportTitleLength"),
  subtitle: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(200).nullable().optional()),
  surveyId: z.string().max(40),
  language: z.string().max(10),
  filters: analyticsFilterSchema.default(EMPTY_FILTER),
  sections: z.array(sectionSchema).max(200),
  isShared: z.boolean().default(false),
});
export type ReportInput = z.output<typeof reportSchema>;

export const generateSchema = z.object({ format: z.enum(["PDF", "XLSX"]) });

export const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;

export const scheduleSchema = z
  .object({
    reportId: z.string().max(40),
    frequency: z.enum(FREQUENCIES),
    dayOfWeek: z.number().int().min(1).max(7).nullable().optional(),
    dayOfMonth: z.number().int().min(1).max(28).nullable().optional(),
    timeOfDay: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "timeOfDay"),
    formats: z.array(z.enum(["PDF", "XLSX"])).min(1, "formatsRequired"),
    recipientUserIds: z.array(z.string().max(40)).max(100).default([]),
    externalEmails: z.array(z.string().trim().toLowerCase().email("emailInvalid")).max(50).default([]),
    stopWhenClosed: z.boolean().default(true),
    endsAt: z.preprocess((v) => (v === "" ? null : v), z.coerce.date().nullable().optional()),
    isActive: z.boolean().default(true),
  })
  .superRefine((d, ctx) => {
    if (d.frequency === "WEEKLY" && !d.dayOfWeek) ctx.addIssue({ code: "custom", path: ["dayOfWeek"], message: "dayRequired" });
    if (d.frequency === "MONTHLY" && !d.dayOfMonth) ctx.addIssue({ code: "custom", path: ["dayOfMonth"], message: "dayRequired" });
    if (!d.recipientUserIds.length && !d.externalEmails.length) ctx.addIssue({ code: "custom", path: ["recipientUserIds"], message: "recipientsRequired" });
  });
export type ScheduleInput = z.output<typeof scheduleSchema>;
