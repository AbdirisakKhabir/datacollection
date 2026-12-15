import type { FieldDevice, Prisma } from "@/generated/prisma/client";
import { fieldInterviewSchema, type FieldInterview, type RefuseReason } from "@/lib/validation/field";
import { checkAnswer, firstKey, nextQuestion, type Answers, type RespondentContext } from "@/shared/survey-engine";
import { distanceMeters } from "@/shared/geo";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { msg } from "../messages";
import {
  checkAfterClose,
  checkClockWrong,
  checkLateSync,
  checkLowAccuracy,
  checkMoved,
  checkNoGps,
  checkOutsideArea,
  checkPathMismatch,
  checkSameSpotBurst,
  correctTime,
  type FieldFlag,
  type FieldSay,
} from "../quality/field-checks";
import { getSettings } from "../settings";
import { logActivity } from "./activity-log";
import { recordCompleteResponse } from "./response-recorder";
import { loadDefinition } from "./surveys";

/**
 * Field sync (spec §7): what the phone downloads, and saving uploaded
 * interviews exactly once. `clientResponseId` makes every upload safe to
 * repeat; refused interviews go to FieldUploadIssue, never lost.
 */

const say: FieldSay = (code, params) => msg(`quality.reasons.${code}`, params);
const num = (d: Prisma.Decimal | null | undefined) => (d == null ? null : Number(d));

/* ------------------------------ download ------------------------------ */

const assignmentSelect = {
  id: true,
  batchId: true,
  surveyId: true,
  regionId: true,
  areaName: true,
  areaLat: true,
  areaLng: true,
  areaRadiusM: true,
  target: true,
  completedCount: true,
  startDate: true,
  endDate: true,
  gpsMode: true,
  instructions: true,
  status: true,
  updatedAt: true,
  survey: {
    select: {
      id: true,
      code: true,
      title: true,
      status: true,
      currentVersionId: true,
      askCustomerType: true,
      askPhone: true,
      showBackButton: true,
      endAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.FieldAssignmentSelect;

/**
 * Everything the phone needs. With `since`, cancelled assignments changed
 * after it are listed for removal; `haveVersions` skips definitions the
 * phone already has (published versions never change).
 */
export async function fieldDownload(user: CurrentUser, options: { since?: Date | null; haveVersions?: string[] } = {}) {
  const assignments = await db.fieldAssignment.findMany({
    where: {
      agentId: user.id,
      OR: [{ status: { not: "CANCELLED" } }, ...(options.since ? [{ status: "CANCELLED" as const, updatedAt: { gt: options.since } }] : [])],
    },
    select: assignmentSelect,
    orderBy: { startDate: "asc" },
  });
  const active = assignments.filter((a) => a.status !== "CANCELLED");
  const versionIds = [...new Set(active.map((a) => a.survey.currentVersionId).filter(Boolean) as string[])];
  const have = new Set(options.haveVersions ?? []);
  const surveys = await Promise.all(
    versionIds.map(async (versionId) => {
      const a = active.find((x) => x.survey.currentVersionId === versionId)!;
      return {
        surveyId: a.surveyId,
        versionId,
        code: a.survey.code,
        title: a.survey.title,
        status: a.survey.status,
        settings: { askCustomerType: a.survey.askCustomerType, askPhone: a.survey.askPhone, showBackButton: a.survey.showBackButton },
        definition: have.has(versionId) ? null : await loadDefinition(versionId),
      };
    }),
  );
  const surveyIds = [...new Set(active.map((a) => a.surveyId))];
  const [regions, quotas] = await Promise.all([
    db.region.findMany({ where: { isActive: true, type: "REGION" }, select: { id: true, name: true, code: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.surveyQuota.findMany({ where: { surveyId: { in: surveyIds } }, select: { surveyId: true, regionId: true, target: true, achieved: true } }),
  ]);
  return {
    serverTime: new Date().toISOString(),
    user: { id: user.id, name: user.name, language: user.language },
    assignments: active.map((a) => ({
      id: a.id,
      surveyId: a.surveyId,
      versionId: a.survey.currentVersionId,
      surveyTitle: a.survey.title,
      surveyStatus: a.survey.status,
      regionId: a.regionId,
      areaName: a.areaName,
      area: a.areaLat != null && a.areaLng != null && a.areaRadiusM ? { lat: num(a.areaLat)!, lng: num(a.areaLng)!, radiusM: a.areaRadiusM } : null,
      target: a.target,
      completedCount: a.completedCount,
      startDate: a.startDate.toISOString().slice(0, 10),
      endDate: a.endDate.toISOString().slice(0, 10),
      gpsMode: a.gpsMode,
      instructions: a.instructions,
      status: a.status,
    })),
    removedAssignmentIds: assignments.filter((a) => a.status === "CANCELLED").map((a) => a.id),
    surveys,
    regions,
    quotas: quotas.map((q) => ({ ...q, at: new Date().toISOString() })),
    settings: await fieldAppSettings(),
  };
}

/* ------------------------------ upload ------------------------------ */

export type ItemResult =
  | { clientResponseId: string; result: "accepted"; responseId: string; ref: number }
  | { clientResponseId: string; result: "duplicate" }
  | { clientResponseId: string; result: "refused"; reason: RefuseReason | "INVALID_FORMAT"; message: string };

/** Engine path for the answers (to compare with the phone's path). */
function replayPath(def: Awaited<ReturnType<typeof loadDefinition>>, answers: Answers, resp: RespondentContext): string[] {
  const path: string[] = [];
  let key = firstKey(def, resp);
  for (let guard = 0; key && guard <= def.questions.length; guard++) {
    path.push(key);
    const next = nextQuestion(def, answers, resp, key);
    key = next.type === "question" ? next.key : null;
  }
  return path;
}

async function refuse(device: FieldDevice, user: Pick<CurrentUser, "id">, item: FieldInterview, reason: RefuseReason): Promise<ItemResult> {
  const issue = await db.fieldUploadIssue.upsert({
    where: { clientResponseId: item.clientResponseId },
    update: {},
    create: { deviceId: device.id, agentId: user.id, clientResponseId: item.clientResponseId, reason, payload: item as unknown as Prisma.InputJsonValue },
  });
  // Supervisors in the agent's assignment region (spec Phase 6 §6.1).
  const assignment = await db.fieldAssignment.findUnique({ where: { id: item.assignmentId }, select: { regionId: true } });
  const agent = await db.user.findUnique({ where: { id: user.id }, select: { name: true } });
  const { notify } = await import("./notifications");
  await notify({
    type: "upload_issue",
    permission: "field_assignments.update",
    regionIds: assignment ? [assignment.regionId] : null,
    title: msg("notifications.messages.upload_issue.title", { agent: agent?.name ?? "" }),
    body: msg(`field.refused.${reason}`),
    link: "/field-assignments/devices?tab=issues",
    dedupeKey: `upload_issue:${issue.id}`,
  });
  return { clientResponseId: item.clientResponseId, result: "refused", reason, message: msg(`field.refused.${reason}`) };
}

/** Rules the phone needs offline (Settings › Field app, phone pattern). */
async function fieldAppSettings() {
  const s = await getSettings(["field.pinMin", "field.pinMax", "field.lockMinutes", "field.keepSentDays", "public.phonePattern"]);
  return { pinMin: s["field.pinMin"], pinMax: s["field.pinMax"], lockMinutes: s["field.lockMinutes"], keepSentDays: s["field.keepSentDays"], phonePattern: s["public.phonePattern"] };
}

type FieldLimits = Awaited<ReturnType<typeof fieldLimits>>;

/** GPS and clock limits from Settings › Data quality. */
async function fieldLimits() {
  const s = await getSettings(["quality.gpsLowAccuracyM", "quality.gpsMovedM", "quality.sameSpotCount", "quality.sameSpotM", "quality.sameSpotMinutes", "quality.clockWrongMinutes", "quality.lateSyncHours"]);
  return {
    lowAccuracyM: s["quality.gpsLowAccuracyM"],
    movedM: s["quality.gpsMovedM"],
    sameSpotCount: s["quality.sameSpotCount"],
    sameSpotM: s["quality.sameSpotM"],
    sameSpotMinutes: s["quality.sameSpotMinutes"],
    clockWrongMinutes: s["quality.clockWrongMinutes"],
    lateSyncHours: s["quality.lateSyncHours"],
  };
}

/** Recent interviews by the same agent at (almost) the same spot. */
async function sameSpotFlag(agentId: string, start: { lat: number; lng: number } | null, startedAt: Date, limits: FieldLimits): Promise<FieldFlag | null> {
  if (!start) return null;
  const window = limits.sameSpotMinutes * 60_000;
  const delta = 0.0005; // ~55 m box, refined with the real distance
  const nearby = await db.response.findMany({
    where: {
      collectedById: agentId,
      channel: "FIELD",
      deletedAt: null,
      startedAt: { gte: new Date(startedAt.getTime() - window), lte: new Date(startedAt.getTime() + window) },
      gpsStartLat: { gte: start.lat - delta, lte: start.lat + delta },
      gpsStartLng: { gte: start.lng - delta, lte: start.lng + delta },
    },
    select: { startedAt: true, gpsStartLat: true, gpsStartLng: true },
  });
  const times = nearby
    .filter((r) => distanceMeters(start, { lat: Number(r.gpsStartLat), lng: Number(r.gpsStartLng) }) <= limits.sameSpotM)
    .map((r) => r.startedAt.getTime());
  return checkSameSpotBurst([...times, startedAt.getTime()], say, { count: limits.sameSpotCount, minutes: limits.sameSpotMinutes });
}

/** One interview: duplicate check, ownership, version, answers, replay, flags, save. */
export interface ProcessOverride {
  /** Supervisor accepting an upload issue: put it into this assignment. */
  assignmentId: string;
}

export async function processInterview(device: FieldDevice, user: Pick<CurrentUser, "id" | "name">, raw: unknown, receivedAt = new Date(), override?: ProcessOverride): Promise<ItemResult> {
  const parsed = fieldInterviewSchema.safeParse(raw);
  const clientResponseId = (raw as { clientResponseId?: string })?.clientResponseId ?? "";
  if (!parsed.success) return { clientResponseId, result: "refused", reason: "INVALID_FORMAT", message: msg("field.refused.INVALID_FORMAT") };
  const item = parsed.data;

  if (await db.response.findUnique({ where: { clientResponseId: item.clientResponseId }, select: { id: true } })) {
    return { clientResponseId: item.clientResponseId, result: "duplicate" };
  }
  const issue = override ? null : await db.fieldUploadIssue.findUnique({ where: { clientResponseId: item.clientResponseId } });
  if (issue) return { clientResponseId: item.clientResponseId, result: "refused", reason: issue.reason as RefuseReason, message: msg(`field.refused.${issue.reason}`) };

  if (override) {
    item.assignmentId = override.assignmentId;
  }
  const assignment = await db.fieldAssignment.findUnique({
    where: { id: item.assignmentId },
    include: { survey: { select: { id: true, status: true, endAt: true, updatedAt: true, code: true } } },
  });
  if (!assignment || (!override && assignment.agentId !== user.id) || assignment.surveyId !== item.surveyId) return refuse(device, user, item, "ASSIGNMENT_NOT_YOURS");
  if (assignment.survey.status === "ARCHIVED") return refuse(device, user, item, "SURVEY_ARCHIVED");
  const version = await db.surveyVersion.findFirst({ where: { id: item.versionId, surveyId: item.surveyId, status: { in: ["PUBLISHED", "SUPERSEDED"] } }, select: { id: true } });
  if (!version) return refuse(device, user, item, "VERSION_NOT_FOUND");

  const def = await loadDefinition(item.versionId);
  const region = assignment.regionId;
  const regionRow = await db.region.findUnique({ where: { id: region }, select: { code: true } });
  const resp: RespondentContext = { language: item.language, channel: "FIELD", region: regionRow?.code, customerType: item.respondent.customerType ?? undefined };

  // Every answer must fit its question.
  const answers: Answers = {};
  if (item.outcome !== "REFUSED") {
    for (const a of item.answers) {
      const q = def.questions.find((x) => x.key === a.key);
      if (!q) {
        if (override) continue; // accepted by a supervisor: drop answers to removed questions
        return refuse(device, user, item, "INVALID_ANSWER");
      }
      if (a.status === "ANSWERED") {
        const check = checkAnswer({ ...q, isRequired: false }, a.value);
        if (!check.ok || check.value === null) {
          if (!override) return refuse(device, user, item, "INVALID_ANSWER");
          a.status = "SKIPPED"; // kept as skipped when a supervisor accepts it
          answers[a.key] = { status: "skipped" };
          continue;
        }
        answers[a.key] = check.value;
      } else answers[a.key] = { status: a.status === "SKIPPED" ? "skipped" : "not_shown" };
    }
  }

  // Phone clock: phone time − server time.
  const offsetSec = Math.round((Date.parse(item.deviceTimeAtSend) - receivedAt.getTime()) / 1000);
  const startedAt = correctTime(new Date(item.startedAt), offsetSec);
  const completedAt = item.completedAt ? correctTime(new Date(item.completedAt), offsetSec) : null;
  const start = item.gpsStart ? { lat: item.gpsStart.lat, lng: item.gpsStart.lng, accuracy: item.gpsStart.accuracy } : null;
  const end = item.gpsEnd ? { lat: item.gpsEnd.lat, lng: item.gpsEnd.lng, accuracy: item.gpsEnd.accuracy } : null;
  const area =
    assignment.areaLat != null && assignment.areaLng != null && assignment.areaRadiusM
      ? { lat: Number(assignment.areaLat), lng: Number(assignment.areaLng), radiusM: assignment.areaRadiusM, name: assignment.areaName }
      : null;
  // The survey's close time: its end date, or when it was closed.
  const closedAt =
    assignment.survey.endAt && assignment.survey.endAt <= receivedAt
      ? assignment.survey.endAt
      : assignment.survey.status === "CLOSED"
        ? assignment.survey.updatedAt
        : null;

  const flags: FieldFlag[] = [];
  if (item.outcome === "COMPLETED") {
    const limits = await fieldLimits();
    const expected = replayPath(def, answers, resp);
    const mismatch = expected.join("|") !== item.path.join("|");
    flags.push(
      ...[
        checkNoGps(assignment.gpsMode, start, say),
        checkLowAccuracy(start, say, limits.lowAccuracyM),
        checkOutsideArea(start, area, say),
        checkMoved(start, end, say, limits.movedM),
        checkClockWrong(offsetSec, say, limits.clockWrongMinutes * 60),
        checkPathMismatch(mismatch, say),
        checkAfterClose(startedAt, closedAt, say),
        checkLateSync(completedAt, receivedAt, say, limits.lateSyncHours),
        await sameSpotFlag(user.id, start, startedAt, limits),
      ].filter((f): f is FieldFlag => f !== null),
    );
  }

  try {
    const saved = await recordCompleteResponse({
      surveyId: item.surveyId,
      versionId: item.versionId,
      channel: "FIELD",
      language: item.language,
      respondent: { regionId: region, customerType: item.respondent.customerType ?? null, phone: item.respondent.phone ?? null },
      answers: item.answers.filter((a) => def.questions.some((q) => q.key === a.key)).map((a) => ({ key: a.key, value: a.value, status: a.status, answeredAt: a.answeredAt ? correctTime(new Date(a.answeredAt), offsetSec) : undefined, other: a.other ?? undefined })),
      path: item.path,
      outcome: item.outcome,
      stopReason: item.outcome === "STOPPED" ? item.stopReason : item.outcome === "COMPLETED" ? (item.noGpsReason ?? null) : null,
      startedAt,
      completedAt,
      clientResponseId: item.clientResponseId,
      assignmentId: assignment.id,
      collectedById: user.id,
      fieldDeviceId: device.id,
      gpsStart: start,
      gpsEnd: end,
      deviceStartedAt: new Date(item.startedAt),
      clockOffsetSec: offsetSec,
      receivedAt,
      flags,
    });
    return { clientResponseId: item.clientResponseId, result: "accepted", responseId: saved.id, ref: saved.number };
  } catch (e) {
    // Two uploads of the same interview at the same moment: the unique id keeps one.
    if ((e as { code?: string }).code === "P2002") return { clientResponseId: item.clientResponseId, result: "duplicate" };
    throw e;
  }
}

/** A batch of up to 25 interviews (spec §7.3), with a sync log and an hourly activity entry. */
export async function processUpload(device: FieldDevice, user: CurrentUser, items: unknown[], meta: { waitingCount?: number; appVersion?: string | null } = {}) {
  const started = Date.now();
  const results: ItemResult[] = [];
  for (const item of items) results.push(await processInterview(device, user, item));
  const accepted = results.filter((r) => r.result === "accepted").length;
  const duplicates = results.filter((r) => r.result === "duplicate").length;
  const refused = results.filter((r) => r.result === "refused").length;
  const offsets = items.map((i) => Date.parse((i as { deviceTimeAtSend?: string })?.deviceTimeAtSend ?? "")).filter((t) => !Number.isNaN(t));

  await db.fieldSyncLog.create({ data: { deviceId: device.id, received: items.length, accepted, duplicates, refused, durationMs: Date.now() - started, appVersion: meta.appVersion ?? null } });
  await db.fieldDevice.update({
    where: { id: device.id },
    data: {
      lastSyncAt: new Date(),
      ...(meta.waitingCount !== undefined ? { waitingCount: Math.max(0, meta.waitingCount - accepted - duplicates) } : {}),
      ...(meta.appVersion ? { appVersion: meta.appVersion } : {}),
      ...(offsets.length ? { clockOffsetSec: Math.round((offsets[offsets.length - 1] - started) / 1000) } : {}),
    },
  });

  // At most one "synced" entry per device per hour, with the totals since the last one.
  if (accepted + refused > 0) {
    const last = await db.activityLog.findFirst({ where: { action: "synced", module: "field_assignments", subjectId: device.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    if (!last || last.createdAt < new Date(Date.now() - 3_600_000)) {
      const totals = await db.fieldSyncLog.aggregate({ where: { deviceId: device.id, ...(last ? { createdAt: { gt: last.createdAt } } : {}) }, _sum: { accepted: true, refused: true } });
      const sent = totals._sum.accepted ?? accepted;
      const ref = totals._sum.refused ?? refused;
      await logActivity(
        {
          action: "synced",
          module: "field_assignments",
          subject: { type: "FieldDevice", id: device.id, label: device.name },
          description: ref
            ? msg("activity.field_assignments.synced_refused", { agent: user.name, count: sent, refused: ref })
            : msg("activity.field_assignments.synced", { agent: user.name, count: sent }),
        },
        { actor: user },
      );
    }
  }
  return { results, accepted, duplicates, refused };
}
