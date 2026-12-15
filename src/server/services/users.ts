import { randomInt } from "node:crypto";
import { ADMIN_ROLES } from "../security/passwords";
import * as monitor from "../security/monitor";
import { requireStepUp } from "../security/step-up";
import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import type { Paginated } from "@/lib/validation/common";
import type {
  CreateUserData,
  UpdateUserData,
  UserListQuery,
} from "@/lib/validation/user";
import type { CurrentUser } from "../authorize";
import { db, type Tx } from "../db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from "../errors";
import { msg } from "../messages";
import { limiters } from "../rate-limit";
import { diffFields, logActivity } from "./activity-log";
import { assertStrongPassword, passwordRules, rememberOldPassword } from "../security/passwords";
import { revokeUserSessions } from "../security/sessions";
import { maskPhone, normalizePhone } from "@/lib/phone";
import { NO_PHONE, phoneColumns, phoneHash, readPhone } from "../security/crypto/field-crypto";

/** Every user column except passwordHash. Use it for all non-login reads. */
export const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  phoneEnc: true,
  phoneLast4: true,
  status: true,
  language: true,
  regionScope: true,
  avatarUrl: true,
  mustChangePassword: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastLoginAt: true,
  lastLoginIp: true,
  roleId: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  role: { select: { id: true, name: true, isLocked: true, description: true } },
  regions: {
    select: { region: { select: { id: true, name: true, code: true } } },
  },
} satisfies Prisma.UserSelect;

type SafeUser = Prisma.UserGetPayload<{ select: typeof safeUserSelect }>;

export type UserStatusView = "ACTIVE" | "INACTIVE" | "LOCKED";

function effectiveStatus(u: {
  status: UserStatusView;
  lockedUntil: Date | null;
}): UserStatusView {
  if (u.status === "LOCKED" && u.lockedUntil && u.lockedUntil <= new Date()) {
    return "ACTIVE";
  }
  return u.status;
}

function toView(u: SafeUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: readPhone(u),
    status: effectiveStatus(u),
    language: u.language,
    regionScope: u.regionScope,
    avatarUrl: u.avatarUrl,
    mustChangePassword: u.mustChangePassword,
    lockedUntil: u.lockedUntil,
    lastLoginAt: u.lastLoginAt,
    lastLoginIp: u.lastLoginIp,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    role: u.role,
    regions: u.regions.map((r) => r.region),
  };
}

export type UserView = ReturnType<typeof toView>;

/* ------------------------------ helpers ------------------------------ */

const PASSWORD_SETS = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  lower: "abcdefghijkmnopqrstuvwxyz",
  digit: "23456789",
  symbol: "!@#$%*?",
};

/** 12-character password with upper, lower, digit and symbol, no look-alikes. */
export function generatePassword(length = 12): string {
  const all = Object.values(PASSWORD_SETS).join("");
  const chars = Object.values(PASSWORD_SETS).map((set) => set[randomInt(set.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function findUserOrThrow(id: string, tx: Tx | typeof db = db) {
  const user = await tx.user.findFirst({
    where: { id, deletedAt: null },
    select: safeUserSelect,
  });
  if (!user) throw new NotFoundError(msg("api.userNotFound"));
  return user;
}

/** Active Super Admins other than `exceptUserId`. */
async function otherActiveSuperAdmins(exceptUserId: string, tx: Tx | typeof db = db) {
  return tx.user.count({
    where: {
      id: { not: exceptUserId },
      deletedAt: null,
      status: "ACTIVE",
      role: { isLocked: true },
    },
  });
}

async function assertNotLastSuperAdmin(target: SafeUser, tx: Tx | typeof db = db) {
  if (!target.role.isLocked || target.status !== "ACTIVE") return;
  if ((await otherActiveSuperAdmins(target.id, tx)) === 0) {
    throw new ConflictError(msg("api.lastSuperAdmin"));
  }
}

/** Only a Super Admin may manage a Super Admin account. */
function assertCanManage(actor: CurrentUser, target: SafeUser) {
  if (target.role.isLocked && !actor.role.isLocked) {
    throw new ForbiddenError(msg("api.onlySuperAdminManagesSuperAdmin"));
  }
}

async function validateUniqueAndRefs(
  data: { email: string; phone?: string | null; roleId: string; regionScope: string; regionIds: string[] },
  actor: CurrentUser,
  excludeId?: string,
) {
  const errors: Record<string, string[]> = {};

  const emailTaken = await db.user.findFirst({
    where: { email: data.email, deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (emailTaken) errors.email = [msg("api.emailTaken")];

  if (data.phone) {
    const phoneTaken = await db.user.findFirst({
      where: { phoneHash: phoneHash(data.phone), deletedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (phoneTaken) errors.phone = [msg("api.phoneTaken")];
  }

  const role = await db.role.findUnique({ where: { id: data.roleId } });
  if (!role) errors.roleId = [msg("api.roleNotFound")];

  let regions: { id: string; name: string }[] = [];
  if (data.regionScope === "SELECTED") {
    regions = await db.region.findMany({
      // Regions only (not districts). Inactive ones can't be given to anyone new.
      where: { id: { in: data.regionIds }, type: "REGION", OR: [{ isActive: true }, ...(excludeId ? [{ users: { some: { userId: excludeId } } }] : [])] },
      select: { id: true, name: true },
    });
    if (regions.length !== new Set(data.regionIds).size) {
      errors.regionIds = [msg("api.regionNotFound")];
    }
  }

  if (Object.keys(errors).length) throw new ValidationError(errors);

  if (role!.isLocked && !actor.role.isLocked) {
    throw new ForbiddenError(msg("api.onlySuperAdminAssigns"));
  }
  return { role: role!, regions };
}

/** Frees the unique email/phone of a soft-deleted user that blocks reuse. */
async function releaseDeletedIdentifiers(tx: Tx, email: string, phone?: string | null) {
  const stale = await tx.user.findMany({
    where: {
      deletedAt: { not: null },
      OR: [{ email }, ...(phone ? [{ phoneHash: phoneHash(phone) }] : [])],
    },
    select: { id: true, email: true },
  });
  for (const u of stale) {
    await tx.user.update({
      where: { id: u.id },
      data: { email: `${u.id}.deleted.${u.email}`.slice(0, 190), ...NO_PHONE },
    });
  }
}

/** Phone numbers are encrypted: search a full number by its hash, or the last 4 digits. */
function phoneSearch(search: string): Prisma.UserWhereInput[] {
  const digits = search.replace(/\D/g, "");
  if (digits.length >= 7) return [{ phoneHash: phoneHash(search) }];
  if (digits.length === 4) return [{ phoneLast4: digits }];
  return [];
}

/* ------------------------------ queries ------------------------------ */

export async function listUsers(query: UserListQuery): Promise<Paginated<UserView>> {
  const where: Prisma.UserWhereInput = { deletedAt: null };
  const and: Prisma.UserWhereInput[] = [];

  if (query.search) {
    // Case-insensitive through utf8mb4_unicode_ci.
    and.push({
      OR: [
        { name: { contains: query.search } },
        { email: { contains: query.search } },
        ...phoneSearch(query.search),
      ],
    });
  }
  if (query.roleId) where.roleId = query.roleId;
  if (query.regionId) where.regions = { some: { regionId: query.regionId } };
  if (query.status === "LOCKED") {
    and.push({ status: "LOCKED", lockedUntil: { gt: new Date() } });
  } else if (query.status === "ACTIVE") {
    and.push({
      OR: [{ status: "ACTIVE" }, { status: "LOCKED", lockedUntil: { lte: new Date() } }],
    });
  } else if (query.status === "INACTIVE") {
    where.status = "INACTIVE";
  }
  if (and.length) where.AND = and;

  const [total, rows] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      select: safeUserSelect,
      orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
      skip: (query.page - 1) * query.perPage,
      take: query.perPage,
    }),
  ]);

  return {
    data: rows.map(toView),
    meta: {
      page: query.page,
      perPage: query.perPage,
      total,
      lastPage: Math.max(1, Math.ceil(total / query.perPage)),
    },
  };
}

export async function getUser(id: string) {
  const user = await db.user.findFirst({
    where: { id, deletedAt: null },
    select: { ...safeUserSelect, createdBy: { select: { id: true, name: true } } },
  });
  if (!user) throw new NotFoundError(msg("api.userNotFound"));
  return { ...toView(user), createdBy: user.createdBy };
}

export type UserDetails = Awaited<ReturnType<typeof getUser>>;

/* ------------------------------ mutations ------------------------------ */

export async function createUser(actor: CurrentUser, input: CreateUserData) {
  await requireStepUp(actor, "users.create");
  const { role, regions } = await validateUniqueAndRefs(input, actor);
  if (ADMIN_ROLES.includes(role.name)) await requireStepUp(actor, "users.grantAdmin");

  const { minLength } = await passwordRules(role.name);
  const temporaryPassword = input.generatePassword ? generatePassword(Math.max(14, minLength)) : undefined;
  if (!temporaryPassword) await assertStrongPassword(input.password!, { name: input.name, email: input.email, roleName: role.name }, "password", actor);
  const passwordHash = await bcrypt.hash(temporaryPassword ?? input.password!, 12);
  const regionIds = input.regionScope === "SELECTED" ? regions.map((r) => r.id) : [];

  const user = await db.$transaction(async (tx) => {
    await releaseDeletedIdentifiers(tx, input.email, input.phone);
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        ...phoneColumns(input.phone),
        passwordHash,
        status: input.status,
        language: input.language,
        regionScope: input.regionScope,
        roleId: role.id,
        mustChangePassword: true,
        createdById: actor.id,
        regions: { create: regionIds.map((regionId) => ({ regionId })) },
      },
      select: safeUserSelect,
    });
    await logActivity(
      {
        action: "created",
        module: "users",
        subject: { type: "User", id: created.id, label: created.name },
        description: msg("activity.users.created", { name: created.name }),
        changes: {
          name: { old: null, new: created.name },
          email: { old: null, new: created.email },
          phone: { old: null, new: maskPhone(readPhone(created)) },
          role: { old: null, new: role.name },
          status: { old: null, new: created.status },
          regions: { old: null, new: regions.length ? regions.map((r) => r.name) : "ALL" },
        },
      },
      { tx, actor },
    );
    return created;
  });

  await monitor.onRoleAssigned(actor, user.name, role.name);
  return { user: toView(user), temporaryPassword };
}

export async function updateUser(actor: CurrentUser, id: string, input: UpdateUserData) {
  const target = await findUserOrThrow(id);
  assertCanManage(actor, target);

  const isSelf = actor.id === id;
  if (isSelf && input.roleId !== target.roleId) {
    throw new ForbiddenError(msg("api.cannotChangeOwnRole"));
  }
  if (isSelf && input.status === "INACTIVE") {
    throw new ForbiddenError(msg("api.cannotDeactivateSelf"));
  }

  const { role, regions } = await validateUniqueAndRefs(input, actor, id);

  const roleChanged = role.id !== target.roleId;
  if (roleChanged && ADMIN_ROLES.includes(role.name)) await requireStepUp(actor, "users.grantAdmin");
  if (roleChanged) {
    const { requestRoleApprovalIfNeeded } = await import("../security/duties");
    await requestRoleApprovalIfNeeded(actor, target, role);
  }
  const deactivating = input.status === "INACTIVE" && target.status !== "INACTIVE";
  if ((roleChanged && !role.isLocked) || deactivating) {
    await assertNotLastSuperAdmin(target);
  }

  const regionIds = input.regionScope === "SELECTED" ? regions.map((r) => r.id) : [];
  const before = {
    name: target.name,
    email: target.email,
    phone: maskPhone(readPhone(target)),
    language: target.language,
    status: effectiveStatus(target),
    role: target.role.name,
    regionScope: target.regionScope,
    regions: target.regions.map((r) => r.region.name).sort(),
  };
  const after = {
    name: input.name,
    email: input.email,
    phone: maskPhone(input.phone ? normalizePhone(input.phone) : null),
    language: input.language,
    status: (input.status === "ACTIVE" && effectiveStatus(target) === "LOCKED"
      ? "LOCKED"
      : input.status) as UserStatusView,
    role: role.name,
    regionScope: input.regionScope,
    regions: regions.map((r) => r.name).sort(),
  };
  const changes = diffFields(before, after);

  const updated = await db.$transaction(async (tx) => {
    await releaseDeletedIdentifiers(tx, input.email, input.phone);
    await tx.userRegion.deleteMany({ where: { userId: id } });
    const saved = await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email,
        ...phoneColumns(input.phone),
        language: input.language,
        regionScope: input.regionScope,
        roleId: role.id,
        // Keep a lock in place; the switch only toggles active/inactive.
        ...(target.status === "LOCKED" && input.status === "ACTIVE" ? {} : { status: input.status }),
        ...(roleChanged || deactivating ? { sessionVersion: { increment: 1 } } : {}),
        regions: { create: regionIds.map((regionId) => ({ regionId })) },
      },
      select: safeUserSelect,
    });
    if (Object.keys(changes).length) {
      await logActivity(
        {
          action: "updated",
          module: "users",
          subject: { type: "User", id, label: saved.name },
          description: msg("activity.users.updated", { name: saved.name }),
          changes,
        },
        { tx, actor },
      );
    }
    return saved;
  });

  if (roleChanged) await monitor.onRoleAssigned(actor, updated.name, role.name);
  return toView(updated);
}

export async function setUserStatus(
  actor: CurrentUser,
  id: string,
  status: "ACTIVE" | "INACTIVE",
) {
  const target = await findUserOrThrow(id);
  assertCanManage(actor, target);
  if (actor.id === id) throw new ForbiddenError(msg("api.cannotDeactivateSelf"));
  if (status === "INACTIVE") await assertNotLastSuperAdmin(target);

  const before = effectiveStatus(target);
  if (before === status) return toView(target);

  const saved = await db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        status,
        ...(status === "ACTIVE" ? { failedLoginAttempts: 0, lockedUntil: null } : {}),
        ...(status === "INACTIVE" ? { sessionVersion: { increment: 1 } } : {}),
      },
      select: safeUserSelect,
    });
    await logActivity(
      {
        action: "status_changed",
        module: "users",
        subject: { type: "User", id, label: target.name },
        description: msg(
          status === "INACTIVE" ? "activity.users.deactivated" : "activity.users.activated",
          { name: target.name },
        ),
        changes: { status: { old: before, new: status } },
      },
      { tx, actor },
    );
    return updated;
  });
  return toView(saved);
}

export async function resetPassword(actor: CurrentUser, id: string) {
  const { success } = await limiters.passwordReset.limit(actor.id);
  if (!success) throw new TooManyRequestsError(msg("api.tooManyRequests"));

  const target = await findUserOrThrow(id);
  assertCanManage(actor, target);

  const temporaryPassword = generatePassword(Math.max(14, (await passwordRules(target.role.name)).minLength));
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  await db.$transaction(async (tx) => {
    const old = await tx.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
    await rememberOldPassword(tx, id, old.passwordHash);
    await tx.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        passwordChangedAt: new Date(),
        sessionVersion: { increment: 1 },
      },
    });
    // An admin reset ends every session of that user (Phase 7 §3.5).
    await revokeUserSessions(id, `admin:${actor.id}`, null, tx);
    await logActivity(
      {
        action: "password_reset",
        module: "users",
        subject: { type: "User", id, label: target.name },
        description: msg("activity.users.password_reset", { name: target.name }),
      },
      { tx, actor },
    );
  });
  const { notify } = await import("./notifications");
  await notify({
    type: "account_security",
    userIds: [id],
    title: msg("notifications.messages.password_reset.title"),
    body: msg("notifications.messages.password_reset.body", { by: actor.name }),
    link: "/change-password",
  });

  return { temporaryPassword };
}

export async function unlockUser(actor: CurrentUser, id: string) {
  const target = await findUserOrThrow(id);
  assertCanManage(actor, target);

  const saved = await db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        status: target.status === "LOCKED" ? "ACTIVE" : target.status,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      select: safeUserSelect,
    });
    await logActivity(
      {
        action: "unlocked",
        module: "users",
        subject: { type: "User", id, label: target.name },
        description: msg("activity.users.unlocked", { name: target.name }),
        changes: { status: { old: effectiveStatus(target), new: updated.status } },
      },
      { tx, actor },
    );
    return updated;
  });
  return toView(saved);
}

export async function deleteUser(actor: CurrentUser, id: string) {
  await requireStepUp(actor, "users.delete");
  const target = await findUserOrThrow(id);
  assertCanManage(actor, target);
  if (actor.id === id) throw new ForbiddenError(msg("api.cannotDeleteSelf"));
  await assertNotLastSuperAdmin(target);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: { deletedAt: new Date(), sessionVersion: { increment: 1 } },
    });
    await logActivity(
      {
        action: "deleted",
        module: "users",
        subject: { type: "User", id, label: target.name },
        description: msg("activity.users.deleted", { name: target.name }),
      },
      { tx, actor },
    );
  });
}
