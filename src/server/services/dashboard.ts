import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { surveyScopeWhere } from "./surveys";

export async function userStats() {
  const now = new Date();
  const [total, active, locked] = await Promise.all([
    db.user.count({ where: { deletedAt: null } }),
    db.user.count({
      where: {
        deletedAt: null,
        OR: [{ status: "ACTIVE" }, { status: "LOCKED", lockedUntil: { lte: now } }],
      },
    }),
    db.user.count({ where: { deletedAt: null, status: "LOCKED", lockedUntil: { gt: now } } }),
  ]);
  return { total, active, locked };
}

export function roleCount() {
  return db.role.count();
}

export function recentActivity(take = 6) {
  return db.activityLog.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    select: { id: true, userName: true, description: true, module: true, action: true, createdAt: true },
  });
}

export function regionNames(ids: string[]) {
  return db.region.findMany({ where: { id: { in: ids } }, select: { name: true }, orderBy: { name: "asc" } });
}

/** Surveys the user can see, not counting archived ones. */
export function surveyCount(user: CurrentUser) {
  return db.survey.count({ where: { AND: [surveyScopeWhere(user), { status: { not: "ARCHIVED" } }] } });
}

/** Completed responses that count (not tests, rejected or deleted) in surveys the user can see. */
export function respondentCount(user: CurrentUser) {
  return db.response.count({
    where: { status: "COMPLETED", isTest: false, deletedAt: null, qualityStatus: { not: "REJECTED" }, survey: surveyScopeWhere(user) },
  });
}
