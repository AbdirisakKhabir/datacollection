import { z } from "zod";

const gps = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000),
    at: z.string().max(40).optional(),
  })
  .nullish();

/** One interview as the phone sends it (spec §7.3). */
export const fieldInterviewSchema = z.object({
  clientResponseId: z.string().uuid(),
  assignmentId: z.string().max(40),
  surveyId: z.string().max(40),
  versionId: z.string().max(40),
  language: z.string().max(10),
  consent: z.boolean(),
  respondent: z.object({ regionId: z.string().max(40).nullish(), customerType: z.enum(["prepaid", "postpaid"]).nullish(), phone: z.string().max(20).nullish() }),
  answers: z
    .array(
      z.object({
        key: z.string().max(60),
        value: z.unknown().optional(),
        other: z.string().max(250).nullish(),
        status: z.enum(["ANSWERED", "SKIPPED", "NOT_SHOWN"]),
        answeredAt: z.string().max(40).optional(),
      }),
    )
    .max(300),
  path: z.array(z.string().max(60)).max(300),
  outcome: z.enum(["COMPLETED", "REFUSED", "STOPPED"]),
  stopReason: z.string().max(60).nullish(),
  noGpsReason: z.string().max(60).nullish(),
  gpsStart: gps,
  gpsEnd: gps,
  startedAt: z.string().max(40),
  completedAt: z.string().max(40).nullish(),
  deviceTimeAtSend: z.string().max(40),
  appVersion: z.string().max(20).nullish(),
});
export type FieldInterview = z.output<typeof fieldInterviewSchema>;

export const fieldUploadSchema = z.object({
  interviews: z.array(z.unknown()).min(1).max(25),
  waitingCount: z.number().int().min(0).max(100_000).optional(),
});

export const fieldLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(190),
  password: z.string().min(1).max(200),
  deviceName: z.string().trim().min(1).max(120),
  appVersion: z.string().max(20).nullish(),
  /** Logging in again on the same phone: retire its old registration. */
  replaceDeviceId: z.string().max(40).nullish(),
});

export const heartbeatSchema = z.object({
  appVersion: z.string().max(20).nullish(),
  waitingCount: z.number().int().min(0).max(100_000).optional(),
  storageUsedMb: z.number().int().min(0).max(1_000_000).nullish(),
  deviceTime: z.string().max(40),
  /** The phone finished a requested sign-out (data cleared). */
  signedOut: z.boolean().optional(),
});

export const REFUSE_REASONS = ["ASSIGNMENT_NOT_YOURS", "VERSION_NOT_FOUND", "INVALID_ANSWER", "SURVEY_ARCHIVED"] as const;
export type RefuseReason = (typeof REFUSE_REASONS)[number];

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "dateInvalid");
const area = {
  areaName: z.string().trim().min(2, "areaNameLength").max(150, "areaNameLength"),
  areaLat: z.number().min(-90).max(90).nullish(),
  areaLng: z.number().min(-180).max(180).nullish(),
  areaRadiusM: z.number().int().min(100, "radiusRange").max(20_000, "radiusRange").nullish(),
};

export const createAssignmentSchema = z
  .object({
    surveyId: z.string().max(40),
    agentIds: z.array(z.string().max(40)).min(1, "agentsRequired").max(100),
    /** Total target; split equally unless `targets` gives one per agent. */
    target: z.number().int().min(1, "targetMin").max(1_000_000),
    targets: z.array(z.number().int().min(0).max(1_000_000)).optional(),
    regionId: z.string().max(40),
    /** Optional district of the region (Settings › Regions). */
    districtId: z.preprocess((v) => (v === "" ? null : v), z.string().max(40).nullish()),
    ...area,
    startDate: dateOnly,
    endDate: dateOnly,
    gpsMode: z.enum(["OFF", "OPTIONAL", "REQUIRED"]).default("REQUIRED"),
    instructions: z.preprocess((v) => (v === "" ? null : v), z.string().max(2000).nullish()),
  })
  .superRefine((d, ctx) => {
    if (d.endDate < d.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "endBeforeStart" });
    if (d.targets && d.targets.length !== d.agentIds.length) ctx.addIssue({ code: "custom", path: ["targets"], message: "targetsPerAgent" });
    if ((d.areaLat == null) !== (d.areaLng == null) || (d.areaLat != null && !d.areaRadiusM)) ctx.addIssue({ code: "custom", path: ["areaRadiusM"], message: "areaIncomplete" });
  });
export type CreateAssignmentInput = z.output<typeof createAssignmentSchema>;

export const updateAssignmentSchema = z
  .object({
    agentId: z.string().max(40).optional(),
    districtId: z.preprocess((v) => (v === "" ? null : v), z.string().max(40).nullish()),
    target: z.number().int().min(1, "targetMin").max(1_000_000).optional(),
    areaName: area.areaName.optional(),
    areaLat: area.areaLat,
    areaLng: area.areaLng,
    areaRadiusM: area.areaRadiusM,
    startDate: dateOnly.optional(),
    endDate: dateOnly.optional(),
    gpsMode: z.enum(["OFF", "OPTIONAL", "REQUIRED"]).optional(),
    instructions: z.preprocess((v) => (v === "" ? null : v), z.string().max(2000).nullish()),
  })
  .superRefine((d, ctx) => {
    if (d.startDate && d.endDate && d.endDate < d.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "endBeforeStart" });
  });
export type UpdateAssignmentInput = z.output<typeof updateAssignmentSchema>;

const optionalId = z.string().max(40).optional().catch(undefined);
const optionalDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);
export const assignmentFilterSchema = z.object({
  surveyId: optionalId,
  agentId: optionalId,
  regionId: optionalId,
  districtId: optionalId,
  status: z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional().catch(undefined),
  batchId: z.string().max(30).optional().catch(undefined),
  from: optionalDay,
  to: optionalDay,
  flaggedOnly: z.enum(["1"]).optional().catch(undefined),
  assignmentId: optionalId,
});
export type AssignmentFilter = z.output<typeof assignmentFilterSchema>;

export const resolveIssueSchema = z.object({
  assignmentId: z.string().max(40).optional(),
  reason: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(255).nullish()),
});
