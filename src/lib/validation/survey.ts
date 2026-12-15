import { LANGUAGE_CODES } from "@/server/languages";
import { CHANNELS, LIMITS, QUESTION_TYPES, SURVEY_FONTS, TEXT_SIZES } from "@/server/survey-engine";
import { z } from "zod";
import { V, paginationSchema } from "./common";

export const SURVEY_STATUSES = ["DRAFT", "SCHEDULED", "LIVE", "PAUSED", "CLOSED", "ARCHIVED"] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];

export const KEY_REGEX = /^[a-z][a-z0-9_]{0,59}$/;

/** Optional category id: "" from an empty dropdown means none. */
const categoryId = z.preprocess((v) => (v === "" ? null : v), z.string().max(191).nullish());

const language = z.string().refine((c) => LANGUAGE_CODES.includes(c), V.required);
const key = z.string().regex(KEY_REGEX, "invalidKey");
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => (v && v.trim() !== "" ? v : null));

/* ------------------------------ conditions ------------------------------ */

export const conditionSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("answer"),
    questionKey: key,
    operator: z.enum([
      "is",
      "is_not",
      "includes",
      "not_includes",
      "eq",
      "neq",
      "gt",
      "lt",
      "between",
      "answered",
      "skipped",
      "empty",
    ]),
    value: z.union([z.string().max(60), z.number(), z.array(z.string().max(60)).max(20)]).optional(),
    value2: z.number().optional(),
  }),
  z.object({
    source: z.literal("respondent"),
    field: z.enum(["region", "customer_type", "language", "channel"]),
    operator: z.enum(["is", "is_not", "one_of"]),
    value: z.union([z.string().max(60), z.array(z.string().max(60)).max(20)]),
  }),
]);

export const conditionGroupSchema = z.object({
  match: z.enum(["ALL", "ANY"]),
  conditions: z.array(conditionSchema).max(20),
});

export const logicRuleSchema = z.object({
  match: z.enum(["ALL", "ANY"]),
  conditions: z.array(conditionSchema).max(20),
  action: z.enum(["GO_TO", "END"]),
  targetKey: key.nullish(),
});

/* ------------------------------ draft tree ------------------------------ */

const questionTextSchema = z.object({
  text: z.string().max(500),
  helpText: optionalText(500),
  lowLabel: optionalText(60),
  highLabel: optionalText(60),
});

export const optionSchema = z.object({
  key,
  value: z.string().min(1).max(60),
  icon: z.string().max(255).nullish(),
  isOther: z.boolean().default(false),
  labels: z.record(z.string(), z.string().max(200)),
});

const nullableInt = z.number().int().nullish();

export const questionSchema = z.object({
  key,
  type: z.enum(QUESTION_TYPES),
  isRequired: z.boolean().default(true),
  newPage: z.boolean().default(false),
  minValue: nullableInt,
  maxValue: nullableInt,
  maxLength: z.number().int().min(1).max(LIMITS.TEXT_MAX_LENGTH).nullish(),
  minSelections: z.number().int().min(0).max(LIMITS.MAX_OPTIONS).nullish(),
  maxSelections: z.number().int().min(1).max(LIMITS.MAX_OPTIONS).nullish(),
  allowOther: z.boolean().default(false),
  icon: z.string().max(255).nullish(),
  displayConditions: conditionGroupSchema.nullish(),
  texts: z.record(z.string(), questionTextSchema),
  options: z.array(optionSchema).max(LIMITS.MAX_OPTIONS, "tooManyOptions"),
  rows: z.array(optionSchema).max(LIMITS.MAX_ROWS, "tooManyOptions").optional(),
  rules: z.array(logicRuleSchema).max(20),
});

export const surveyTextsSchema = z.object({
  intro: optionalText(5000),
  thankYou: optionalText(5000),
  retry: optionalText(160),
  consent: optionalText(5000),
});

export const surveyStyleSchema = z.object({
  fontFamily: z.enum(SURVEY_FONTS),
  textSize: z.enum(TEXT_SIZES),
});

export const draftSaveSchema = z
  .object({
    revision: z.number().int().min(0),
    style: surveyStyleSchema.nullish(),
    texts: z.record(z.string(), surveyTextsSchema),
    questions: z.array(questionSchema).max(LIMITS.MAX_QUESTIONS, "tooManyQuestions"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.questions.forEach((q, i) => {
      if (seen.has(q.key)) ctx.addIssue({ code: "custom", path: ["questions", i, "key"], message: "duplicateKey" });
      seen.add(q.key);
      const optionKeys = new Set<string>();
      q.options.forEach((o, j) => {
        if (optionKeys.has(o.key)) {
          ctx.addIssue({ code: "custom", path: ["questions", i, "options", j, "key"], message: "duplicateKey" });
        }
        optionKeys.add(o.key);
      });
      // Rows share the key space with the columns (one answer_options table).
      (q.rows ?? []).forEach((o, j) => {
        if (optionKeys.has(o.key)) {
          ctx.addIssue({ code: "custom", path: ["questions", i, "rows", j, "key"], message: "duplicateKey" });
        }
        optionKeys.add(o.key);
      });
    });
  });

export type DraftSaveInput = z.input<typeof draftSaveSchema>;
export type DraftSaveData = z.output<typeof draftSaveSchema>;

/* ------------------------------ surveys ------------------------------ */

export const createSurveySchema = z.object({
  title: z.string().trim().min(2, "surveyTitleLength").max(150, "surveyTitleLength"),
  categoryId,
  description: optionalText(5000),
  channels: z.array(z.enum(CHANNELS)).default([]),
  copyFromSurveyId: z.string().nullish(),
});

export const updateSurveySchema = z.object({
  title: z.string().trim().min(2, "surveyTitleLength").max(150, "surveyTitleLength"),
  categoryId,
  description: optionalText(5000),
});

const dateish = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.coerce.date().nullable(),
);

export const ASK_MODES = ["OFF", "OPTIONAL", "REQUIRED"] as const;
export type AskMode = (typeof ASK_MODES)[number];

export const surveySettingsSchema = z
  .object({
    channels: z.array(z.enum(CHANNELS)),
    startAt: dateish,
    endAt: dateish,
    regionTarget: z.enum(["ALL", "SELECTED"]),
    regionIds: z.array(z.string()).default([]),
    quotas: z
      .array(z.object({ regionId: z.string(), target: z.number().int().min(1).max(10_000_000) }))
      .default([]),
    responseLimit: z.number().int().min(1).max(100_000_000).nullable(),
    minCompletionSeconds: z.number().int().min(0).max(86_400).nullable(),
    allowMultipleAnswers: z.boolean(),
    retry: z.record(z.string(), z.string().max(160)).optional(),
    // Web survey (Phase 3). Left out = unchanged.
    askRegion: z.enum(ASK_MODES).optional(),
    askCustomerType: z.enum(ASK_MODES).optional(),
    askPhone: z.enum(ASK_MODES).optional(),
    showBackButton: z.boolean().optional(),
    botCheck: z.boolean().optional(),
    abandonAfterHours: z.number().int().min(1).max(720).optional(),
    consent: z.record(z.string(), z.string().max(1000)).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.startAt && d.endAt && d.endAt <= d.startAt) {
      ctx.addIssue({ code: "custom", path: ["endAt"], message: "endBeforeStart" });
    }
    if (d.regionTarget === "SELECTED" && d.regionIds.length === 0) {
      ctx.addIssue({ code: "custom", path: ["regionIds"], message: V.regionsRequired });
    }
    if (d.regionTarget === "SELECTED") {
      d.quotas.forEach((q, i) => {
        if (!d.regionIds.includes(q.regionId)) {
          ctx.addIssue({ code: "custom", path: ["quotas", i, "regionId"], message: "quotaRegionNotTargeted" });
        }
      });
    }
  });

export type SurveySettingsInput = z.input<typeof surveySettingsSchema>;
export type SurveySettingsData = z.output<typeof surveySettingsSchema>;

const optionalString = z.string().trim().max(150).optional().catch(undefined);
const optionalDate = z.preprocess(
  (v) => (v === "" || v === undefined ? undefined : v),
  z.coerce.date().optional().catch(undefined),
);

export const surveyListQuerySchema = paginationSchema.extend({
  status: z.enum(SURVEY_STATUSES).optional().catch(undefined),
  search: optionalString,
  channel: z.enum(CHANNELS).optional().catch(undefined),
  categoryId: z.string().max(191).optional().catch(undefined),
  createdById: optionalString,
  dateFrom: optionalDate,
  dateTo: optionalDate,
  includeArchived: z
    .preprocess((v) => v === "true" || v === true, z.boolean())
    .optional()
    .catch(false),
  sort: z.enum(["updatedAt", "title", "startAt"]).catch("updatedAt").default("updatedAt"),
  direction: z.enum(["asc", "desc"]).catch("desc").default("desc"),
});

export type SurveyListQuery = z.output<typeof surveyListQuerySchema>;

export const publishSchema = z.object({
  changeNote: z.string().trim().max(255).nullish(),
});

/* ------------------------------ preview ------------------------------ */

const answerValueSchema = z.union([z.string().max(1000), z.number(), z.array(z.string().max(60)).max(20)]);

export const previewNextSchema = z.object({
  versionId: z.string().nullish(),
  answers: z.record(
    z.string(),
    z.union([answerValueSchema, z.object({ status: z.enum(["skipped", "not_shown"]) })]),
  ),
  respondent: z.object({
    region: z.string().max(10).nullish(),
    customerType: z.enum(["prepaid", "postpaid"]).nullish(),
  }),
  currentKey: z.string().max(60).nullable(),
  channel: z.enum(CHANNELS),
  language: language,
  /** SMS/USSD: the typed reply. */
  reply: z.string().max(1000).nullish(),
  /** Web: the structured answer (null = skip). */
  value: answerValueSchema.nullish(),
  page: z.number().int().min(0).max(10).default(0),
  /** USSD multiple choice: options picked so far and which screen is showing. */
  ussdSelections: z.array(z.string().max(60)).max(20).default([]),
  ussdStage: z.enum(["menu", "add_another"]).default("menu"),
});

export type PreviewNextInput = z.input<typeof previewNextSchema>;
