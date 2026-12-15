import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, ForbiddenError } from "../errors";
import { msg } from "../messages";
import { getSettings } from "../settings";
import { logActivity } from "../services/activity-log";
import { ADMIN_ROLES } from "./passwords";
import { revokeUserSessions } from "./sessions";

/**
 * Separation of duties (Phase 7 §4.4), both off by default:
 * - a survey can't be published by the person who last edited its draft;
 * - giving someone Admin or Super Admin is a request another Super Admin approves.
 */

export async function assertSecondPersonPublishes(actor: CurrentUser, survey: { updatedById: string | null }) {
  const { "security.publishNeedsSecondPerson": on } = await getSettings(["security.publishNeedsSecondPerson"]);
  if (on && survey.updatedById === actor.id) throw new ForbiddenError(msg("api.publishNeedsSecondPerson"), { code: "SECOND_PERSON_REQUIRED" });
}

/** Throws 409 ROLE_APPROVAL_REQUESTED after creating the request, when the setting is on. */
export async function requestRoleApprovalIfNeeded(actor: CurrentUser, target: { id: string; name: string }, role: { id: string; name: string }) {
  if (!ADMIN_ROLES.includes(role.name)) return;
  const { "security.adminRoleNeedsApproval": on } = await getSettings(["security.adminRoleNeedsApproval"]);
  if (!on) return;
  const existing = await db.exportApproval.findFirst({ where: { requestedById: actor.id, status: "PENDING", scope: { path: "$.userId", equals: target.id } } });
  if (!existing) {
    const row = await db.exportApproval.create({
      data: { requestedById: actor.id, scope: { kind: "role_change", userId: target.id, roleId: role.id, role: role.name, user: target.name }, reason: msg("security.approvals.roleReason", { name: target.name, role: role.name }).slice(0, 255), expiresAt: new Date(Date.now() + 7 * 86_400_000) },
    });
    const { notify } = await import("../services/notifications");
    await notify({ type: "security_alert", superAdminsOnly: true, title: msg("security.approvals.roleRequestTitle", { by: actor.name, name: target.name, role: role.name }), link: "/admin/security/access?tab=approvals", dedupeKey: `role_change:${row.id}` });
  }
  throw new ConflictError(msg("api.roleApprovalRequested", { role: role.name }), { code: "ROLE_APPROVAL_REQUESTED" });
}

/** Called when another Super Admin approves the request. */
export async function applyApprovedRoleChange(approver: CurrentUser, requesterId: string, userId: string, roleId: string) {
  if (!approver.role.isLocked) throw new ForbiddenError(msg("api.onlySuperAdmin"));
  if (approver.id === requesterId) throw new ForbiddenError(msg("api.approvalOwn"));
  const [user, role] = await Promise.all([db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: { select: { name: true } } } }), db.role.findUnique({ where: { id: roleId } })]);
  if (!user || !role) return;
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { roleId, sessionVersion: { increment: 1 } } });
    await revokeUserSessions(userId, `admin:${approver.id}`, null, tx);
    await logActivity(
      { action: "updated", module: "users", subject: { type: "User", id: userId, label: user.name }, description: msg("activity.users.updated", { name: user.name }), changes: { role: { old: user.role.name, new: role.name } } },
      { tx, actor: approver },
    );
  });
  const { onRoleAssigned } = await import("./monitor");
  await onRoleAssigned(approver, user.name, role.name);
}
