import { customAlphabet } from "nanoid";
import type { Prisma } from "@/generated/prisma/client";
import type { AssignmentFilter, CreateAssignmentInput, UpdateAssignmentInput } from "@/lib/validation/field";
import { can, type CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { splitTarget } from "../quality/field-checks";
import { logActivity } from "./activity-log";
import { processInterview } from "./field-sync";
import { surveyScopeWhere } from "./surveys";

/**
 * Field assignments for supervisors (spec §3, §11.2, §12). Region scope:
 * a scoped supervisor sees and creates assignments only in their regions.
 */

const makeBatchId = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 12);
const OPEN_SURVEY = ["LIVE", "SCHEDULED"] as const;

export function assignmentScopeWhere(user: CurrentUser): Prisma.FieldAssignmentWhereInput {
  const region: Prisma.FieldAssignmentWhereInput = user.regionScope === "ALL" ? {} : { regionId: { in: user.regionIds } };
  // Phase 7 §4.5 (IDOR): people who can't manage assignments (field agents) see only their own.
  if (!can(user, "field_assignments.create") && !can(user, "field_assignments.update")) return { ...region, agentId: user.id };
  return region;
}

/** Local day as a DATE value (dates are whole days, Somaliland time). */
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const todayLocal = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);

/* ------------------------------ agents ------------------------------ */

/** Active users who can collect (responses.create), in the supervisor's regions. */
export async function agentCandidates(user: CurrentUser) {
  const users = await db.user.findMany({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      role: { OR: [{ isLocked: true }, { permissions: { some: { permission: { name: "responses.create" } } } }] },
      ...(user.regionScope === "SELECTED" ? { OR: [{ regionScope: "ALL" }, { regions: { some: { regionId: { in: user.regionIds } } } }] } : {}),
    },
    select: { id: true, name: true, email: true, role: { select: { name: true } } },
    orderBy: { name: "asc" },
  });
  return users;
}

/* ------------------------------ list / get ------------------------------ */

function filterWhere(user: CurrentUser, f: AssignmentFilter): Prisma.FieldAssignmentWhereInput {
  const and: Prisma.FieldAssignmentWhereInput[] = [assignmentScopeWhere(user), { survey: surveyScopeWhere(user) }];
  if (f.surveyId) and.push({ surveyId: f.surveyId });
  if (f.agentId) and.push({ agentId: f.agentId });
  if (f.regionId) and.push({ regionId: f.regionId });
  if (f.districtId) and.push({ districtId: f.districtId });
  if (f.status) and.push({ status: f.status });
  if (f.batchId) and.push({ batchId: f.batchId });
  if (f.from) and.push({ endDate: { gte: day(f.from) } });
  if (f.to) and.push({ startDate: { lte: day(f.to) } });
  return { AND: and };
}

const listInclude = {
  survey: { select: { id: true, code: true, title: true, status: true } },
  agent: { select: { id: true, name: true, fieldDevices: { where: { status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } }, select: { waitingCount: true, lastSyncAt: true } } } },
  region: { select: { id: true, name: true } },
} satisfies Prisma.FieldAssignmentInclude;

export async function listAssignments(user: CurrentUser, f: AssignmentFilter) {
  const rows = await db.fieldAssignment.findMany({ where: filterWhere(user, f), include: listInclude, orderBy: [{ status: "asc" }, { endDate: "asc" }], take: 500 });
  const flagged = await db.response.groupBy({
    by: ["assignmentId"],
    where: { assignmentId: { in: rows.map((r) => r.id) }, qualityStatus: "FLAGGED", deletedAt: null },
    _count: { _all: true },
  });
  const flags = new Map(flagged.map((g) => [g.assignmentId, g._count._all]));
  const today = todayLocal();
  const counts = await db.fieldAssignment.groupBy({ by: ["status"], where: { AND: [assignmentScopeWhere(user), { survey: surveyScopeWhere(user) }] }, _count: { _all: true } });
  return {
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>,
    data: rows.map((a) => ({
      id: a.id,
      batchId: a.batchId,
      survey: a.survey,
      agent: { id: a.agent.id, name: a.agent.name },
      region: a.region,
      areaName: a.areaName,
      startDate: a.startDate.toISOString().slice(0, 10),
      endDate: a.endDate.toISOString().slice(0, 10),
      target: a.target,
      completedCount: a.completedCount,
      status: a.status,
      waitingOnPhones: a.agent.fieldDevices.reduce((s, d) => s + d.waitingCount, 0),
      lastSyncAt: a.agent.fieldDevices.map((d) => d.lastSyncAt).filter(Boolean).sort().at(-1) ?? null,
      flagged: flags.get(a.id) ?? 0,
      overdue: a.status !== "COMPLETED" && a.status !== "CANCELLED" && a.endDate.toISOString().slice(0, 10) < today && a.completedCount < a.target,
    })),
  };
}

async function findForUser(user: CurrentUser, id: string) {
  const a = await db.fieldAssignment.findFirst({
    where: { AND: [{ id }, assignmentScopeWhere(user), { survey: surveyScopeWhere(user) }] },
    include: { survey: { select: { id: true, code: true, title: true, status: true, startAt: true, endAt: true } }, agent: { select: { id: true, name: true } }, region: { select: { id: true, name: true } } },
  });
  if (!a) throw new NotFoundError(msg("api.fieldAssignmentNotFound"));
  return a;
}

const label = (a: { agent: { name: string }; areaName: string }) => `${a.agent.name} – ${a.areaName}`;

export async function getAssignment(user: CurrentUser, id: string) {
  const a = await findForUser(user, id);
  const where = { assignmentId: id, deletedAt: null, isTest: false };
  const [byStatus, flagged, avg, perDay, interviews] = await Promise.all([
    db.response.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.response.count({ where: { ...where, qualityStatus: "FLAGGED" } }),
    db.response.aggregate({ where: { ...where, status: "COMPLETED" }, _avg: { durationSeconds: true } }),
    db.$queryRaw<{ d: Date | string; n: bigint }[]>`
      SELECT DATE(DATE_ADD(completedAt, INTERVAL 3 HOUR)) AS d, COUNT(*) AS n FROM responses
      WHERE assignmentId = ${id} AND status = 'COMPLETED' AND deletedAt IS NULL AND isTest = FALSE GROUP BY d ORDER BY d`,
    db.response.findMany({
      where,
      select: { id: true, number: true, status: true, qualityStatus: true, startedAt: true, completedAt: true, durationSeconds: true, gpsStartLat: true, gpsStartLng: true, stopReason: true, _count: { select: { flags: true } } },
      orderBy: { startedAt: "desc" },
      take: 500,
    }),
  ]);
  const s = Object.fromEntries(byStatus.map((b) => [b.status, b._count._all])) as Record<string, number>;
  const completed = s.COMPLETED ?? 0;
  const refused = s.SCREENED_OUT ?? 0;
  const stopped = s.ABANDONED ?? 0;
  const total = completed + refused + stopped;
  return {
    id: a.id,
    batchId: a.batchId,
    survey: a.survey,
    agent: a.agent,
    region: a.region,
    areaName: a.areaName,
    area: a.areaLat != null && a.areaLng != null && a.areaRadiusM ? { lat: Number(a.areaLat), lng: Number(a.areaLng), radiusM: a.areaRadiusM } : null,
    target: a.target,
    completedCount: a.completedCount,
    startDate: a.startDate.toISOString().slice(0, 10),
    endDate: a.endDate.toISOString().slice(0, 10),
    gpsMode: a.gpsMode,
    instructions: a.instructions,
    status: a.status,
    stats: {
      completed,
      refused,
      stopped,
      refusalRate: total ? Math.round((refused / total) * 1000) / 10 : null,
      avgSeconds: avg._avg.durationSeconds ? Math.round(avg._avg.durationSeconds) : null,
      flagged,
    },
    perDay: perDay.map((r) => ({ day: r.d instanceof Date ? r.d.toISOString().slice(0, 10) : String(r.d).slice(0, 10), count: Number(r.n) })),
    interviews: interviews.map((r) => ({
      id: r.id,
      number: r.number,
      status: r.status,
      qualityStatus: r.qualityStatus,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      durationSeconds: r.durationSeconds,
      lat: r.gpsStartLat == null ? null : Number(r.gpsStartLat),
      lng: r.gpsStartLng == null ? null : Number(r.gpsStartLng),
      flags: r._count.flags,
      stopReason: r.stopReason,
    })),
  };
}

/* ------------------------------ create / update ------------------------------ */

/** A district of the assignment's region that can still be chosen. */
async function checkDistrict(regionId: string, districtId: string) {
  const d = await db.region.findUnique({ where: { id: districtId }, select: { type: true, parentId: true, isActive: true } });
  if (!d || d.type !== "DISTRICT" || d.parentId !== regionId) throw new ValidationError({ districtId: [msg("api.districtNotInRegion")] });
  if (!d.isActive) throw new ValidationError({ districtId: [msg("api.regionInactive")] });
}

async function checkSurveyAndRegion(user: CurrentUser, surveyId: string, regionId: string) {
  const survey = await db.survey.findFirst({ where: { id: surveyId, ...surveyScopeWhere(user) }, include: { regions: true } });
  if (!survey) throw new NotFoundError(msg("api.surveyNotFound"));
  if (!(OPEN_SURVEY as readonly string[]).includes(survey.status)) throw new ValidationError({ surveyId: [msg("api.fieldSurveyNotOpen")] });
  if (survey.regionTarget === "SELECTED" && !survey.regions.some((r) => r.regionId === regionId)) throw new ValidationError({ regionId: [msg("api.fieldRegionNotTargeted")] });
  if (user.regionScope === "SELECTED" && !user.regionIds.includes(regionId)) throw new ForbiddenError(msg("api.fieldRegionScope"));
  const region = await db.region.findUnique({ where: { id: regionId }, select: { id: true, type: true, isActive: true } });
  if (!region || region.type !== "REGION") throw new ValidationError({ regionId: [msg("api.regionNotFound")] });
  if (!region.isActive) throw new ValidationError({ regionId: [msg("api.regionInactive")] });
  return survey;
}

async function checkAgents(user: CurrentUser, ids: string[]) {
  const allowed = new Set((await agentCandidates(user)).map((a) => a.id));
  if (ids.some((id) => !allowed.has(id))) throw new ValidationError({ agentIds: [msg("api.fieldAgentNotAllowed")] });
}

export async function createAssignments(user: CurrentUser, input: CreateAssignmentInput) {
  const survey = await checkSurveyAndRegion(user, input.surveyId, input.regionId);
  if (input.districtId) await checkDistrict(input.regionId, input.districtId);
  const agentIds = [...new Set(input.agentIds)];
  await checkAgents(user, agentIds);
  const targets = input.targets ?? splitTarget(input.target, agentIds.length);
  if (targets.some((t) => t < 1)) throw new ValidationError({ targets: [msg("api.fieldTargetTooSmall")] });
  const batchId = agentIds.length > 1 ? makeBatchId() : null;
  const agents = await db.user.findMany({ where: { id: { in: agentIds } }, select: { id: true, name: true } });
  const region = await db.region.findUniqueOrThrow({ where: { id: input.regionId }, select: { name: true } });

  return db.$transaction(async (tx) => {
    const created = [];
    for (const [i, agentId] of agentIds.entries()) {
      created.push(
        await tx.fieldAssignment.create({
          data: {
            batchId,
            surveyId: input.surveyId,
            agentId,
            regionId: input.regionId,
            districtId: input.districtId ?? null,
            areaName: input.areaName,
            areaLat: input.areaLat ?? null,
            areaLng: input.areaLng ?? null,
            areaRadiusM: input.areaLat != null ? (input.areaRadiusM ?? null) : null,
            target: targets[i],
            startDate: day(input.startDate),
            endDate: day(input.endDate),
            gpsMode: input.gpsMode,
            instructions: input.instructions ?? null,
            createdById: user.id,
          },
        }),
      );
    }
    const name = (id: string) => agents.find((a) => a.id === id)?.name ?? "";
    await logActivity(
      agentIds.length === 1
        ? {
            action: "created",
            module: "field_assignments",
            subject: { type: "FieldAssignment", id: created[0].id, label: `${name(agentIds[0])} – ${input.areaName}` },
            description: msg("activity.field_assignments.created", { survey: survey.title, agent: name(agentIds[0]), area: input.areaName, target: targets[0] }),
          }
        : {
            action: "bulk_created",
            module: "field_assignments",
            subject: { type: "FieldAssignmentBatch", id: batchId!, label: input.areaName },
            description: msg("activity.field_assignments.bulk_created", { survey: survey.title, count: agentIds.length, region: region.name, target: targets.reduce((a, b) => a + b, 0) }),
            changes: { agents: { old: null, new: agentIds.map(name) }, targets: { old: null, new: targets } },
          },
      { tx, actor: user },
    );
    return { batchId, ids: created.map((c) => c.id) };
  });
}

export async function updateAssignment(user: CurrentUser, id: string, input: UpdateAssignmentInput) {
  const a = await findForUser(user, id);
  if (a.status === "CANCELLED") throw new ConflictError(msg("api.fieldAssignmentCancelled"));
  if (input.agentId && input.agentId !== a.agent.id) await checkAgents(user, [input.agentId]);
  const data: Prisma.FieldAssignmentUncheckedUpdateInput = {};
  const changes: Record<string, { old: unknown; new: unknown }> = {};
  const set = (field: string, oldValue: unknown, newValue: unknown, value: unknown = newValue) => {
    if (newValue === undefined || JSON.stringify(oldValue) === JSON.stringify(newValue)) return;
    (data as Record<string, unknown>)[field] = value;
    changes[field] = { old: oldValue, new: newValue };
  };
  set("agentId", a.agent.id, input.agentId);
  if (input.districtId !== undefined) {
    if (input.districtId && input.districtId !== a.districtId) await checkDistrict(a.regionId, input.districtId);
    set("districtId", a.districtId, input.districtId);
  }
  set("target", a.target, input.target);
  set("areaName", a.areaName, input.areaName);
  if (input.areaLat !== undefined) set("areaLat", a.areaLat == null ? null : Number(a.areaLat), input.areaLat);
  if (input.areaLng !== undefined) set("areaLng", a.areaLng == null ? null : Number(a.areaLng), input.areaLng);
  if (input.areaRadiusM !== undefined) set("areaRadiusM", a.areaRadiusM, input.areaRadiusM);
  set("startDate", a.startDate.toISOString().slice(0, 10), input.startDate, input.startDate ? day(input.startDate) : undefined);
  set("endDate", a.endDate.toISOString().slice(0, 10), input.endDate, input.endDate ? day(input.endDate) : undefined);
  set("gpsMode", a.gpsMode, input.gpsMode);
  if (input.instructions !== undefined) set("instructions", a.instructions, input.instructions);
  if (!Object.keys(changes).length) return getAssignment(user, id);
  if (changes.target && a.status === "COMPLETED" && Number(changes.target.new) > a.completedCount) data.status = "IN_PROGRESS";

  const what = Object.entries(changes)
    .map(([k, v]) => (k === "target" ? msg("field.changes.target", { old: String(v.old), new: String(v.new) }) : msg(`field.changes.${k}`)))
    .join(", ");
  await db.$transaction(async (tx) => {
    await tx.fieldAssignment.update({ where: { id }, data });
    await logActivity(
      { action: "updated", module: "field_assignments", subject: { type: "FieldAssignment", id, label: label(a) }, description: msg("activity.field_assignments.updated", { what, agent: a.agent.name, area: a.areaName }), changes },
      { tx, actor: user },
    );
  });
  return getAssignment(user, id);
}

export async function setAssignmentStatus(user: CurrentUser, id: string, kind: "cancel" | "complete") {
  const a = await findForUser(user, id);
  const to = kind === "cancel" ? "CANCELLED" : "COMPLETED";
  if (a.status === to || a.status === "CANCELLED") throw new ConflictError(msg("api.fieldAssignmentState"));
  await db.$transaction(async (tx) => {
    await tx.fieldAssignment.update({ where: { id }, data: { status: to } });
    const action = kind === "cancel" ? "cancelled" : "completed";
    await logActivity(
      { action, module: "field_assignments", subject: { type: "FieldAssignment", id, label: label(a) }, description: msg(`activity.field_assignments.${action}`, { agent: a.agent.name, area: a.areaName }), changes: { status: { old: a.status, new: to } } },
      { tx, actor: user },
    );
  });
  return getAssignment(user, id);
}

/** Only an assignment without interviews can be deleted; otherwise cancel it. */
export async function deleteAssignment(user: CurrentUser, id: string) {
  const a = await findForUser(user, id);
  if (await db.response.count({ where: { assignmentId: id } })) throw new ConflictError(msg("api.fieldAssignmentHasInterviews"));
  await db.$transaction(async (tx) => {
    await tx.fieldAssignment.delete({ where: { id } });
    await logActivity({ action: "deleted", module: "field_assignments", subject: { type: "FieldAssignment", id, label: label(a) }, description: msg("activity.field_assignments.deleted", { agent: a.agent.name, area: a.areaName }) }, { tx, actor: user });
  });
}

/* ------------------------------ map / agents ------------------------------ */

function responseFilter(user: CurrentUser, f: AssignmentFilter): Prisma.ResponseWhereInput {
  const and: Prisma.ResponseWhereInput[] = [
    { channel: "FIELD", deletedAt: null, isTest: false, survey: surveyScopeWhere(user) },
    user.regionScope === "SELECTED" ? { regionId: { in: user.regionIds } } : {},
  ];
  if (f.surveyId) and.push({ surveyId: f.surveyId });
  if (f.agentId) and.push({ collectedById: f.agentId });
  if (f.regionId) and.push({ regionId: f.regionId });
  if (f.districtId) and.push({ assignment: { districtId: f.districtId } });
  if (f.assignmentId) and.push({ assignmentId: f.assignmentId });
  if (f.from) and.push({ startedAt: { gte: new Date(`${f.from}T00:00:00+03:00`) } });
  if (f.to) and.push({ startedAt: { lt: new Date(new Date(`${f.to}T00:00:00+03:00`).getTime() + 86_400_000) } });
  if (f.flaggedOnly) and.push({ qualityStatus: "FLAGGED" });
  return { AND: and };
}

export const MAP_MAX_POINTS = 5000;

export async function mapPoints(user: CurrentUser, f: AssignmentFilter) {
  const [points, areas] = await Promise.all([
    db.response.findMany({
      where: { AND: [responseFilter(user, f), { gpsStartLat: { not: null } }] },
      select: { id: true, number: true, gpsStartLat: true, gpsStartLng: true, status: true, qualityStatus: true, startedAt: true, collectedBy: { select: { name: true } }, assignmentId: true, _count: { select: { flags: true } } },
      orderBy: { startedAt: "desc" },
      take: MAP_MAX_POINTS,
    }),
    db.fieldAssignment.findMany({
      where: { AND: [filterWhere(user, { ...f, from: undefined, to: undefined }), { areaLat: { not: null } }, { status: { not: "CANCELLED" } }] },
      select: { id: true, areaName: true, areaLat: true, areaLng: true, areaRadiusM: true, agent: { select: { name: true } } },
      take: 500,
    }),
  ]);
  return {
    points: points.map((p) => ({
      id: p.id,
      number: p.number,
      lat: Number(p.gpsStartLat),
      lng: Number(p.gpsStartLng),
      status: p.status,
      quality: p.qualityStatus,
      flags: p._count.flags,
      agent: p.collectedBy?.name ?? null,
      assignmentId: p.assignmentId,
      at: p.startedAt,
    })),
    areas: areas.map((a) => ({ id: a.id, name: a.areaName, agent: a.agent.name, lat: Number(a.areaLat), lng: Number(a.areaLng), radiusM: a.areaRadiusM ?? 0 })),
    truncated: points.length >= MAP_MAX_POINTS,
  };
}

/** One row per agent (spec §12.5). */
export async function agentPerformance(user: CurrentUser, f: AssignmentFilter) {
  const agents = await agentCandidates(user);
  const ids = f.agentId ? agents.filter((a) => a.id === f.agentId).map((a) => a.id) : agents.map((a) => a.id);
  if (!ids.length) return [];
  const where = responseFilter(user, { ...f, agentId: undefined });
  const todayStart = new Date(`${todayLocal()}T00:00:00+03:00`);
  const [byStatus, byQuality, today, durations, last, assignments, devices] = await Promise.all([
    db.response.groupBy({ by: ["collectedById", "status"], where: { AND: [where, { collectedById: { in: ids } }] }, _count: { _all: true } }),
    db.response.groupBy({ by: ["collectedById", "qualityStatus"], where: { AND: [where, { collectedById: { in: ids } }, { status: "COMPLETED" }] }, _count: { _all: true } }),
    db.response.groupBy({ by: ["collectedById"], where: { AND: [where, { collectedById: { in: ids } }, { status: "COMPLETED" }, { completedAt: { gte: todayStart } }] }, _count: { _all: true } }),
    db.response.groupBy({ by: ["collectedById"], where: { AND: [where, { collectedById: { in: ids } }, { status: "COMPLETED" }] }, _avg: { durationSeconds: true } }),
    db.response.groupBy({ by: ["collectedById"], where: { AND: [where, { collectedById: { in: ids } }, { gpsStartLat: { not: null } }] }, _max: { startedAt: true } }),
    db.fieldAssignment.groupBy({ by: ["agentId"], where: { agentId: { in: ids }, status: { in: ["NOT_STARTED", "IN_PROGRESS"] }, ...assignmentScopeWhere(user) }, _count: { _all: true } }),
    db.fieldDevice.findMany({ where: { userId: { in: ids }, status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } }, select: { userId: true, waitingCount: true, lastSyncAt: true } }),
  ]);
  const get = <T extends { collectedById: string | null }>(rows: T[], id: string) => rows.filter((r) => r.collectedById === id);
  return agents
    .filter((a) => ids.includes(a.id))
    .map((a) => {
      const st = Object.fromEntries(get(byStatus, a.id).map((r) => [r.status, r._count._all])) as Record<string, number>;
      const q = Object.fromEntries(get(byQuality, a.id).map((r) => [r.qualityStatus, r._count._all])) as Record<string, number>;
      const completed = st.COMPLETED ?? 0;
      const all = completed + (st.SCREENED_OUT ?? 0) + (st.ABANDONED ?? 0);
      const mine = devices.filter((d) => d.userId === a.id);
      return {
        id: a.id,
        name: a.name,
        activeAssignments: assignments.find((x) => x.agentId === a.id)?._count._all ?? 0,
        completed,
        completedToday: get(today, a.id)[0]?._count._all ?? 0,
        avgSeconds: get(durations, a.id)[0]?._avg.durationSeconds ? Math.round(get(durations, a.id)[0]._avg.durationSeconds!) : null,
        refusalRate: all ? Math.round(((st.SCREENED_OUT ?? 0) / all) * 1000) / 10 : null,
        flaggedPct: completed ? Math.round((((q.FLAGGED ?? 0) / completed) * 1000)) / 10 : null,
        rejectedPct: completed ? Math.round((((q.REJECTED ?? 0) / completed) * 1000)) / 10 : null,
        waiting: mine.reduce((s, d) => s + d.waitingCount, 0),
        lastSyncAt: mine.map((d) => d.lastSyncAt).filter(Boolean).sort().at(-1) ?? null,
        lastLocationAt: get(last, a.id)[0]?._max.startedAt ?? null,
      };
    });
}

/* ------------------------------ upload issues ------------------------------ */

export async function listUploadIssues(user: CurrentUser) {
  const scoped = user.regionScope === "ALL" ? undefined : (await agentCandidates(user)).map((a) => a.id);
  const issues = await db.fieldUploadIssue.findMany({ where: { ...(scoped ? { agentId: { in: scoped } } : {}) }, orderBy: { createdAt: "desc" }, take: 500 });
  const agents = await db.user.findMany({ where: { id: { in: [...new Set(issues.map((i) => i.agentId))] } }, select: { id: true, name: true } });
  return issues.map((i) => {
    const p = i.payload as { assignmentId?: string; surveyId?: string; startedAt?: string; outcome?: string };
    return {
      id: i.id,
      agent: agents.find((a) => a.id === i.agentId) ?? { id: i.agentId, name: "—" },
      reason: i.reason,
      reasonText: msg(`field.refused.${i.reason}`),
      status: i.status,
      assignmentId: p.assignmentId ?? null,
      surveyId: p.surveyId ?? null,
      startedAt: p.startedAt ?? null,
      outcome: p.outcome ?? null,
      resolution: i.resolution,
      createdAt: i.createdAt,
    };
  });
}

export async function acceptUploadIssue(user: CurrentUser, id: string, assignmentId?: string) {
  const issue = await db.fieldUploadIssue.findUnique({ where: { id } });
  if (!issue || issue.status !== "OPEN") throw new NotFoundError(msg("api.fieldUploadIssueNotFound"));
  const target = await findForUser(user, assignmentId ?? (issue.payload as { assignmentId?: string }).assignmentId ?? "");
  const device = await db.fieldDevice.findUniqueOrThrow({ where: { id: issue.deviceId } });
  const agent = await db.user.findUniqueOrThrow({ where: { id: issue.agentId }, select: { id: true, name: true } });
  const result = await processInterview(device, agent, issue.payload, new Date(), { assignmentId: target.id });
  if (result.result === "refused") throw new ValidationError({ assignmentId: [result.message] }, result.message);
  await db.$transaction(async (tx) => {
    await tx.fieldUploadIssue.update({ where: { id }, data: { status: "ACCEPTED", resolvedById: user.id, resolvedAt: new Date(), resolution: target.id } });
    await logActivity(
      { action: "upload_issue_accepted", module: "field_assignments", subject: { type: "FieldUploadIssue", id, label: agent.name }, description: msg("activity.field_assignments.upload_issue_accepted", { agent: agent.name, area: target.areaName }) },
      { tx, actor: user },
    );
  });
  return result;
}

export async function dismissUploadIssue(user: CurrentUser, id: string, reason?: string | null) {
  const issue = await db.fieldUploadIssue.findUnique({ where: { id } });
  if (!issue || issue.status !== "OPEN") throw new NotFoundError(msg("api.fieldUploadIssueNotFound"));
  const agent = await db.user.findUnique({ where: { id: issue.agentId }, select: { name: true } });
  await db.$transaction(async (tx) => {
    await tx.fieldUploadIssue.update({ where: { id }, data: { status: "DISMISSED", resolvedById: user.id, resolvedAt: new Date(), resolution: reason ?? null } });
    await logActivity(
      { action: "upload_issue_dismissed", module: "field_assignments", subject: { type: "FieldUploadIssue", id, label: agent?.name ?? "" }, description: msg("activity.field_assignments.upload_issue_dismissed", { agent: agent?.name ?? "", reason: reason ?? "—" }) },
      { tx, actor: user },
    );
  });
}

/* ------------------------------ page data ------------------------------ */

/** Surveys, agents and regions the supervisor can use on the Field Work pages. */
export async function fieldPageOptions(user: CurrentUser, openOnly = false) {
  const [surveys, agents, regions, districts] = await Promise.all([
    db.survey.findMany({
      where: { AND: [surveyScopeWhere(user), openOnly ? { status: { in: [...OPEN_SURVEY] } } : { status: { not: "DRAFT" } }] },
      select: { id: true, code: true, title: true, status: true, startAt: true, endAt: true, regionTarget: true, regions: { select: { regionId: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    agentCandidates(user),
    db.region.findMany({ where: { isActive: true, type: "REGION", ...(user.regionScope === "ALL" ? {} : { id: { in: user.regionIds } }) }, select: { id: true, name: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.region.findMany({ where: { isActive: true, type: "DISTRICT", ...(user.regionScope === "ALL" ? {} : { parentId: { in: user.regionIds } }) }, select: { id: true, name: true, parentId: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  ]);
  return {
    surveys: surveys.map((s) => ({
      id: s.id,
      code: s.code,
      title: s.title,
      status: s.status,
      startAt: s.startAt?.toISOString() ?? null,
      endAt: s.endAt?.toISOString() ?? null,
      regionIds: s.regionTarget === "SELECTED" ? s.regions.map((r) => r.regionId) : null,
    })),
    agents: agents.map((a) => ({ id: a.id, name: a.name, email: a.email })),
    regions,
    districts,
  };
}

/** Activity entries about one assignment (newest first). */
export async function assignmentActivity(id: string) {
  return db.activityLog.findMany({
    where: { module: "field_assignments", subjectId: id },
    select: { id: true, userId: true, userName: true, action: true, module: true, subjectType: true, subjectId: true, subjectLabel: true, description: true, changes: true, ipAddress: true, userAgent: true, createdAt: true, user: { select: { avatarUrl: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/** Assignment values for the edit form. */
export async function assignmentForEdit(user: CurrentUser, id: string) {
  const a = await findForUser(user, id);
  return {
    id: a.id,
    surveyId: a.surveyId,
    agentIds: [a.agentId],
    regionId: a.regionId,
    districtId: a.districtId,
    areaName: a.areaName,
    areaLat: a.areaLat == null ? null : Number(a.areaLat),
    areaLng: a.areaLng == null ? null : Number(a.areaLng),
    areaRadiusM: a.areaRadiusM ?? 2000,
    target: a.target,
    startDate: a.startDate.toISOString().slice(0, 10),
    endDate: a.endDate.toISOString().slice(0, 10),
    gpsMode: a.gpsMode,
    instructions: a.instructions ?? "",
    status: a.status,
  };
}

/** Open assignments, for accepting an upload issue into one. */
export async function openAssignmentLabels(user: CurrentUser) {
  const rows = await db.fieldAssignment.findMany({
    where: { AND: [assignmentScopeWhere(user), { status: { in: ["NOT_STARTED", "IN_PROGRESS"] } }] },
    select: { id: true, areaName: true, agent: { select: { name: true } }, survey: { select: { code: true } } },
    orderBy: { endDate: "desc" },
    take: 300,
  });
  return rows.map((r) => ({ id: r.id, label: `${r.survey.code} · ${label(r)}` }));
}
