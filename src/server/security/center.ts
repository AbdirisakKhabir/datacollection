import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { getSetting, getSettings } from "../settings";
import { logActivity } from "../services/activity-log";
import { unusedAccounts } from "./access-reviews";
import { openAlertCounts } from "./alerts";
import { emergencyState } from "./emergency";
import { keyRing } from "./crypto/keys";

/**
 * Security Center (Phase 7 §12): the overview numbers, the regular
 * security routine (§12.3), and export approvals (§9.2).
 */

/** Routine tasks and how often (days) they are due. */
export const ROUTINE = [
  { task: "daily_summary", everyDays: 1, who: "system_admin" },
  { task: "zap_review", everyDays: 7, who: "developer" },
  { task: "dependency_review", everyDays: 7, who: "developer" },
  { task: "restore_test", everyDays: 31, who: "system_admin_it" },
  { task: "medium_alerts_review", everyDays: 31, who: "system_admin" },
  { task: "unused_accounts_check", everyDays: 31, who: "system_admin" },
  { task: "access_review", everyDays: 92, who: "super_admin" },
  { task: "backup_key_check", everyDays: 92, who: "super_admin" },
  { task: "key_rotation", everyDays: 366, who: "it_security" },
  { task: "pen_test", everyDays: 366, who: "it_security" },
  { task: "policy_review", everyDays: 366, who: "it_security" },
  { task: "incident_drill", everyDays: 366, who: "it_security" },
] as const;
export type RoutineTask = (typeof ROUTINE)[number]["task"];
export const ROUTINE_TASKS = ROUTINE.map((r) => r.task) as RoutineTask[];

export async function routineStatus(now = new Date()) {
  const rows = await db.securityTaskLog.findMany({ orderBy: { doneAt: "desc" }, take: 500 });
  const names = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.doneById))] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return ROUTINE.map((r) => {
    const last = rows.find((x) => x.task === r.task);
    const dueAt = last ? new Date(last.doneAt.getTime() + r.everyDays * 86_400_000) : null;
    return { ...r, lastDoneAt: last?.doneAt ?? null, lastBy: last ? (names.get(last.doneById) ?? null) : null, note: last?.note ?? null, dueAt, overdue: !dueAt || dueAt < now };
  });
}

export async function markTaskDone(actor: CurrentUser, task: string, note?: string | null) {
  if (!ROUTINE_TASKS.includes(task as RoutineTask)) throw new ValidationError({ task: [msg("validation.invalid")] });
  const label = msg(`security.routine.tasks.${task}`);
  await db.$transaction(async (tx) => {
    await tx.securityTaskLog.create({ data: { task, doneById: actor.id, note: note?.slice(0, 500) ?? null } });
    await logActivity({ action: "task_done", module: "security", subject: null, description: msg("activity.security.task_done", { task: label }), changes: note ? { note: { old: null, new: note.slice(0, 200) } } : undefined }, { tx, actor });
  });
  return routineStatus();
}

/** The checklist score: share of routine tasks that are not overdue, plus key setup checks. */
export async function overview(now = new Date()) {
  const [alerts, unused, review, routine, emergency, chain, s, sessions] = await Promise.all([
    openAlertCounts(),
    unusedAccounts(now),
    db.accessReview.findFirst({ orderBy: { startedAt: "desc" }, include: { items: { select: { decision: true } } } }),
    routineStatus(now),
    emergencyState(),
    getSetting("security.lastChainCheck"),
    getSettings(["security.contacts", "security.cspReportOnly"]),
    db.userSession.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
  ]);
  const lastRotation = routine.find((r) => r.task === "key_rotation")?.lastDoneAt ?? null;
  const lastScan = routine.find((r) => r.task === "zap_review")?.lastDoneAt ?? null;
  const checks = [
    { key: "contacts", ok: s["security.contacts"].length > 0 },
    { key: "cspEnforced", ok: !s["security.cspReportOnly"] },
    { key: "chainOk", ok: Boolean(chain?.ok) },
    { key: "noCriticalAlerts", ok: alerts.CRITICAL === 0 && alerts.HIGH === 0 },
    { key: "keysConfigured", ok: Boolean(process.env.ENCRYPTION_KEYS || process.env.SETTINGS_ENCRYPTION_KEY) && Boolean(process.env.BLIND_INDEX_KEY) },
    { key: "noEmergency", ok: emergency.every((e) => !e.isOn) },
    ...routine.map((r) => ({ key: `routine.${r.task}`, ok: !r.overdue })),
  ];
  return {
    alerts,
    unused: { soon: unused.length, list: unused.slice(0, 10) },
    accessReview: review ? { id: review.id, startedAt: review.startedAt, dueAt: review.dueAt, completedAt: review.completedAt, open: review.items.filter((i) => !i.decision).length } : null,
    lastKeyRotation: lastRotation,
    currentKey: keyRing().current,
    lastChainCheck: chain,
    lastScan,
    emergency,
    activeSessions: sessions,
    score: { ok: checks.filter((c) => c.ok).length, total: checks.length, checks },
  };
}

/* ------------------------------ export approvals (§9.2) ------------------------------ */

export const APPROVAL_MINUTES = 24 * 60;

export async function requestExportApproval(actor: CurrentUser, input: { kind: string; surveyId?: string | null; reason: string }) {
  const pending = await db.exportApproval.count({ where: { requestedById: actor.id, status: "PENDING", expiresAt: { gt: new Date() } } });
  if (pending >= 5) throw new ConflictError(msg("api.approvalTooMany"));
  const row = await db.exportApproval.create({
    data: { requestedById: actor.id, scope: { kind: input.kind, surveyId: input.surveyId ?? null } as Prisma.InputJsonValue, reason: input.reason.slice(0, 255), expiresAt: new Date(Date.now() + APPROVAL_MINUTES * 60_000) },
  });
  const { notify } = await import("../services/notifications");
  await notify({ type: "security_alert", permission: "security.update", title: msg("security.approvals.requestTitle", { name: actor.name }), body: input.reason.slice(0, 300), link: "/admin/security/access?tab=approvals", dedupeKey: `export_approval:${row.id}` });
  return row;
}

export async function listApprovals(status?: string) {
  const rows = await db.exportApproval.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 200 });
  const names = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.requestedById, r.decidedById]).filter(Boolean) as string[])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return rows.map((r) => ({ ...r, requestedBy: names.get(r.requestedById) ?? null, decidedBy: r.decidedById ? (names.get(r.decidedById) ?? null) : null }));
}

export async function decideApproval(actor: CurrentUser, id: string, approve: boolean) {
  const row = await db.exportApproval.findUnique({ where: { id } });
  if (!row) throw new NotFoundError(msg("api.notFound"));
  if (row.status !== "PENDING" || row.expiresAt < new Date()) throw new ConflictError(msg("api.approvalDecided"));
  if (row.requestedById === actor.id) throw new ForbiddenError(msg("api.approvalOwn"));
  const requester = await db.user.findUnique({ where: { id: row.requestedById }, select: { id: true, name: true } });
  const scope = row.scope as { kind?: string; userId?: string; roleId?: string };
  await db.$transaction(async (tx) => {
    await tx.exportApproval.update({ where: { id }, data: { status: approve ? "APPROVED" : "REJECTED", decidedById: actor.id, decidedAt: new Date(), expiresAt: approve ? new Date(Date.now() + 60 * 60_000) : row.expiresAt } });
    const isRole = scope.kind === "role_change";
    await logActivity(
      {
        action: isRole ? (approve ? "role_change_approved" : "role_change_rejected") : approve ? "export_approved" : "export_rejected",
        module: "security",
        subject: requester ? { type: "User", id: requester.id, label: requester.name } : null,
        description: msg(isRole ? (approve ? "activity.security.role_change_approved" : "activity.security.role_change_rejected") : approve ? "activity.security.export_approved" : "activity.security.export_rejected", { name: requester?.name ?? "—" }),
      },
      { tx, actor },
    );
  });
  if (approve && scope.kind === "role_change" && scope.userId && scope.roleId) {
    const { applyApprovedRoleChange } = await import("./duties");
    await applyApprovedRoleChange(actor, row.requestedById, scope.userId, scope.roleId);
  }
  if (requester) {
    const { notify } = await import("../services/notifications");
    await notify({ type: "security_alert", userIds: [requester.id], title: msg(approve ? "security.approvals.approvedTitle" : "security.approvals.rejectedTitle"), body: row.reason, dedupeKey: `export_approval_decided:${id}` });
  }
  return { id, status: approve ? "APPROVED" : "REJECTED" };
}
