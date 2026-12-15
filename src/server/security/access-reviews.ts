import type { Prisma } from "@/generated/prisma/client";
import { ALL_PERMISSIONS, isValidPermission } from "../access";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { getSettings } from "../settings";
import { logActivity } from "../services/activity-log";
import { revokeUserSessions } from "./sessions";

/**
 * Access control upkeep (Phase 7 §4): access reviews every N months,
 * automatic deactivation of unused accounts, and the "Who can do what"
 * report. Reviews keep a copy of each user's role and regions as they were.
 */

const SYSTEM = { id: null, name: "System" };
export const DECISIONS = ["KEEP", "CHANGE", "DEACTIVATE"] as const;
export type Decision = (typeof DECISIONS)[number];

/* ------------------------------ access reviews ------------------------------ */

export async function startReview(actor: CurrentUser | null, now = new Date()) {
  const open = await db.accessReview.findFirst({ where: { completedAt: null }, select: { id: true } });
  if (open) throw new ConflictError(msg("api.accessReviewOpen"), { reviewId: open.id });
  const { "security.accessReviewDueDays": dueDays } = await getSettings(["security.accessReviewDueDays"]);
  const users = await db.user.findMany({
    where: { deletedAt: null, status: { not: "INACTIVE" } },
    select: { id: true, regionScope: true, role: { select: { name: true } }, regions: { select: { region: { select: { name: true } } } } },
    orderBy: { name: "asc" },
  });
  const review = await db.$transaction(async (tx) => {
    const r = await tx.accessReview.create({
      data: {
        startedAt: now,
        dueAt: new Date(now.getTime() + dueDays * 86_400_000),
        startedById: actor?.id ?? null,
        items: { create: users.map((u) => ({ userId: u.id, roleName: u.role.name.slice(0, 60), regions: (u.regionScope === "ALL" ? ["ALL"] : u.regions.map((x) => x.region.name)) as Prisma.InputJsonValue })) },
      },
    });
    await logActivity(
      { action: "access_review_started", module: "security", subject: { type: "AccessReview", id: r.id, label: reviewName(now) }, description: msg("activity.security.access_review_started", { name: reviewName(now), count: users.length }) },
      { tx, actor: actor ?? SYSTEM },
    );
    return r;
  });
  return review;
}

/** "Q1 2027" from the start date. */
export function reviewName(d: Date) {
  return `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;
}

export async function listReviews() {
  const rows = await db.accessReview.findMany({ orderBy: { startedAt: "desc" }, take: 50, include: { items: { select: { decision: true } } } });
  return rows.map((r) => ({
    id: r.id,
    name: reviewName(r.startedAt),
    startedAt: r.startedAt,
    dueAt: r.dueAt,
    completedAt: r.completedAt,
    total: r.items.length,
    decided: r.items.filter((i) => i.decision).length,
    kept: r.items.filter((i) => i.decision === "KEEP").length,
    changed: r.items.filter((i) => i.decision === "CHANGE").length,
    deactivated: r.items.filter((i) => i.decision === "DEACTIVATE").length,
  }));
}

export async function getReview(id: string) {
  const r = await db.accessReview.findUnique({ where: { id }, include: { items: { orderBy: { id: "asc" } } } });
  if (!r) throw new NotFoundError(msg("api.notFound"));
  const ids = [...new Set([...r.items.map((i) => i.userId), ...r.items.map((i) => i.decidedById).filter(Boolean), r.startedById].filter(Boolean) as string[])];
  const users = new Map(
    (await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true, status: true, lastLoginAt: true, lastActivityAt: true, deletedAt: true } })).map((u) => [u.id, u]),
  );
  return {
    id: r.id,
    name: reviewName(r.startedAt),
    startedAt: r.startedAt,
    dueAt: r.dueAt,
    completedAt: r.completedAt,
    startedBy: r.startedById ? (users.get(r.startedById)?.name ?? null) : null,
    overdue: !r.completedAt && r.dueAt < new Date(),
    items: r.items.map((i) => {
      const u = users.get(i.userId);
      return {
        id: i.id,
        userId: i.userId,
        name: u?.name ?? "—",
        email: u?.email ?? "",
        status: u?.deletedAt ? "DELETED" : (u?.status ?? "DELETED"),
        role: i.roleName,
        regions: i.regions as string[],
        lastLoginAt: u?.lastLoginAt ?? null,
        lastActivityAt: u?.lastActivityAt ?? null,
        decision: i.decision as Decision | null,
        note: i.note,
        decidedBy: i.decidedById ? (users.get(i.decidedById)?.name ?? null) : null,
        decidedAt: i.decidedAt,
      };
    }),
  };
}

/** Keep / Change / Deactivate one user. Deactivate takes effect at once (sessions end). */
export async function decideItem(actor: CurrentUser, reviewId: string, itemId: string, decision: Decision, note?: string | null) {
  const item = await db.accessReviewItem.findFirst({ where: { id: itemId, reviewId }, include: { review: true } });
  if (!item) throw new NotFoundError(msg("api.notFound"));
  if (item.review.completedAt) throw new ConflictError(msg("api.accessReviewClosed"));
  const target = await db.user.findUnique({ where: { id: item.userId }, select: { id: true, name: true, status: true, role: { select: { isLocked: true } } } });
  if (decision === "DEACTIVATE") {
    if (!target) throw new NotFoundError(msg("api.userNotFound"));
    if (target.id === actor.id) throw new ValidationError({ decision: [msg("api.cannotDeactivateSelf")] });
    if (target.role.isLocked) {
      const others = await db.user.count({ where: { id: { not: target.id }, deletedAt: null, status: "ACTIVE", role: { isLocked: true } } });
      if (!others) throw new ValidationError({ decision: [msg("api.lastSuperAdmin")] });
    }
  }
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.accessReviewItem.update({ where: { id: itemId }, data: { decision, note: note?.slice(0, 255) ?? null, decidedById: actor.id, decidedAt: now } });
    if (decision === "DEACTIVATE" && target && target.status !== "INACTIVE") {
      await tx.user.update({ where: { id: target.id }, data: { status: "INACTIVE", deactivatedReason: "access_review", sessionVersion: { increment: 1 } } });
      await revokeUserSessions(target.id, `admin:${actor.id}`, null, tx);
      await logActivity(
        { action: "deactivated", module: "users", subject: { type: "User", id: target.id, label: target.name }, description: msg("activity.users.deactivated_review", { name: target.name }) },
        { tx, actor },
      );
    }
  });
  return getReview(reviewId);
}

export async function completeReview(actor: CurrentUser, reviewId: string) {
  const r = await db.accessReview.findUnique({ where: { id: reviewId }, include: { items: true } });
  if (!r) throw new NotFoundError(msg("api.notFound"));
  if (r.completedAt) throw new ConflictError(msg("api.accessReviewClosed"));
  const open = r.items.filter((i) => !i.decision).length;
  if (open) throw new ValidationError({ items: [msg("api.accessReviewUndecided", { count: open })] }, msg("api.accessReviewUndecided", { count: open }));
  const count = (d: Decision) => r.items.filter((i) => i.decision === d).length;
  await db.$transaction(async (tx) => {
    await tx.accessReview.update({ where: { id: reviewId }, data: { completedAt: new Date() } });
    await tx.securityTaskLog.create({ data: { task: "access_review", doneById: actor.id, note: reviewName(r.startedAt) } });
    await logActivity(
      {
        action: "access_review_completed",
        module: "security",
        subject: { type: "AccessReview", id: r.id, label: reviewName(r.startedAt) },
        description: msg("activity.security.access_review_completed", { name: reviewName(r.startedAt), kept: count("KEEP"), changed: count("CHANGE"), deactivated: count("DEACTIVATE") }),
      },
      { tx, actor },
    );
  });
  return getReview(reviewId);
}

/** Nightly: start a review when the last one is older than the setting; flag overdue ones. */
export async function reviewHousekeeping(now = new Date()) {
  const { "security.accessReviewMonths": months } = await getSettings(["security.accessReviewMonths"]);
  const last = await db.accessReview.findFirst({ orderBy: { startedAt: "desc" } });
  let started = false;
  if (months > 0) {
    const due = new Date(last?.startedAt ?? 0);
    due.setUTCMonth(due.getUTCMonth() + months);
    if ((!last || last.completedAt) && due <= now) {
      await startReview(null, now);
      started = true;
      const { notify } = await import("../services/notifications");
      await notify({ type: "security_alert", superAdminsOnly: true, title: msg("security.access.reviewStartedTitle"), body: msg("security.access.reviewStartedBody"), link: "/admin/security/access", dedupeKey: `access_review_start:${now.toISOString().slice(0, 10)}` });
    }
  }
  const open = await db.accessReview.findFirst({ where: { completedAt: null }, include: { items: { where: { decision: null }, select: { id: true } } } });
  let overdue = 0;
  if (open && open.dueAt < now && open.items.length) {
    overdue = open.items.length;
    const { notify } = await import("../services/notifications");
    await notify({ type: "security_alert", superAdminsOnly: true, title: msg("security.access.overdueTitle", { count: overdue }), body: msg("security.access.overdueBody"), link: "/admin/security/access", dedupeKey: `access_review_overdue:${open.id}:${now.toISOString().slice(0, 10)}` });
  }
  return { started, overdue };
}

/* ------------------------------ unused accounts ------------------------------ */

/** Accounts that would be deactivated tonight, and the ones within 14 days of it (Security Center). */
export async function unusedAccounts(now = new Date(), soonDays = 14) {
  const s = await getSettings(["security.unusedAccountDays", "security.neverUsedDays"]);
  const base = { deletedAt: null, status: { not: "INACTIVE" as const }, role: { isLocked: false } };
  const users = await db.user.findMany({ where: base, select: { id: true, name: true, email: true, createdAt: true, lastLoginAt: true, lastActivityAt: true, role: { select: { name: true } } } });
  const out: { id: string; name: string; email: string; role: string; lastUsed: Date | null; deactivateOn: Date; neverUsed: boolean }[] = [];
  for (const u of users) {
    const lastUsed = [u.lastLoginAt, u.lastActivityAt].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null;
    const days = lastUsed ? s["security.unusedAccountDays"] : s["security.neverUsedDays"];
    if (days <= 0) continue;
    const deactivateOn = new Date((lastUsed ?? u.createdAt).getTime() + days * 86_400_000);
    if (deactivateOn.getTime() <= now.getTime() + soonDays * 86_400_000) out.push({ id: u.id, name: u.name, email: u.email, role: u.role.name, lastUsed, deactivateOn, neverUsed: !lastUsed });
  }
  return out.sort((a, b) => a.deactivateOn.getTime() - b.deactivateOn.getTime());
}

/** Nightly job (§4.2). Super Admin accounts are never deactivated automatically. */
export async function deactivateUnusedAccounts(now = new Date()) {
  const due = (await unusedAccounts(now, 0)).filter((u) => u.deactivateOn <= now);
  const { notify, usersWith } = await import("../services/notifications");
  const admins = (await usersWith("users.update")).map((a) => a.id);
  for (const u of due) {
    const reason = u.neverUsed ? "never_used" : "unused";
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: u.id }, data: { status: "INACTIVE", deactivatedReason: reason, sessionVersion: { increment: 1 } } });
      await revokeUserSessions(u.id, "deactivated", null, tx);
      await logActivity(
        {
          action: "auto_deactivated",
          module: "users",
          subject: { type: "User", id: u.id, label: u.name },
          description: u.neverUsed ? msg("activity.users.auto_deactivated_never", { name: u.name }) : msg("activity.users.auto_deactivated", { name: u.name, days: Math.round((now.getTime() - u.lastUsed!.getTime()) / 86_400_000) }),
        },
        { tx, actor: SYSTEM },
      );
    });
    await notify({ type: "account_security", userIds: [u.id], title: msg("notifications.messages.auto_deactivated.title"), body: msg("notifications.messages.auto_deactivated.body"), dedupeKey: `auto_deactivated:${u.id}:${now.toISOString().slice(0, 10)}` });
    await notify({ type: "account_security", userIds: admins, title: msg("notifications.messages.auto_deactivated_admin.title", { name: u.name }), body: msg("notifications.messages.auto_deactivated_admin.body", { name: u.name }), link: `/admin/users/${u.id}`, dedupeKey: `auto_deactivated_admin:${u.id}:${now.toISOString().slice(0, 10)}` });
  }
  return { deactivated: due.length };
}

/* ------------------------------ who can do what (§4.3) ------------------------------ */

export const SENSITIVE = ["responses.export", "responses.delete", "users.create", "users.update", "users.delete", "roles.update", "settings.update", "security.view", "security.update", "activity_log.export", "reports.export"] as const;

export async function accessReport(view: "user" | "permission" | "changes", range?: { from?: Date; to?: Date }) {
  if (view === "changes") {
    const rows = await db.activityLog.findMany({
      where: {
        OR: [{ module: "roles" }, { module: "users", action: { in: ["created", "updated", "deactivated", "auto_deactivated", "deleted"] } }],
        createdAt: { gte: range?.from ?? new Date(Date.now() - 90 * 86_400_000), ...(range?.to ? { lte: range.to } : {}) },
      },
      orderBy: { seq: "desc" },
      take: 2000,
      select: { createdAt: true, userName: true, module: true, action: true, subjectLabel: true, description: true },
    });
    return { view, rows };
  }
  const users = await db.user.findMany({
    where: { deletedAt: null },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, email: true, status: true, regionScope: true, lastLoginAt: true,
      regions: { select: { region: { select: { name: true } } } },
      role: { select: { name: true, isLocked: true, permissions: { select: { permission: { select: { name: true } } } } } },
    },
  });
  const lastChange = new Map<string, Date>();
  const changes = await db.activityLog.groupBy({ by: ["subjectId"], where: { module: "users", action: { in: ["created", "updated"] }, subjectId: { in: users.map((u) => u.id) } }, _max: { createdAt: true } });
  for (const c of changes) if (c.subjectId && c._max.createdAt) lastChange.set(c.subjectId, c._max.createdAt);
  const perms = (u: (typeof users)[number]) => (u.role.isLocked ? [...ALL_PERMISSIONS] : u.role.permissions.map((p) => p.permission.name).filter(isValidPermission));
  if (view === "user") {
    return {
      view,
      rows: users.map((u) => ({
        id: u.id, name: u.name, email: u.email, status: u.status, role: u.role.name,
        regions: u.regionScope === "ALL" ? ["ALL"] : u.regions.map((r) => r.region.name),
        permissions: perms(u), lastLoginAt: u.lastLoginAt, accessChangedAt: lastChange.get(u.id) ?? null,
      })),
    };
  }
  return {
    view,
    rows: SENSITIVE.map((p) => ({ permission: p, users: users.filter((u) => u.status !== "INACTIVE" && perms(u).includes(p)).map((u) => ({ id: u.id, name: u.name, role: u.role.name })) })),
  };
}
