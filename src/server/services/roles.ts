import {
  diffPermissions,
  normalizePermissions,
} from "@/lib/permission-matrix";
import * as monitor from "../security/monitor";
import { requireStepUp } from "../security/step-up";
import type { CreateRoleData, UpdateRoleData } from "@/lib/validation/role";
import { ACCESS, ALL_PERMISSIONS, isValidPermission } from "../access";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../errors";
import { msg } from "../messages";
import { diffFields, logActivity } from "./activity-log";

export interface RoleSummary {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isLocked: boolean;
  usersCount: number;
  permissionsCount: number;
  createdAt: Date;
}

const activeUsers = { deletedAt: null } as const;

export async function listRoles(): Promise<RoleSummary[]> {
  const roles = await db.role.findMany({
    orderBy: [{ isLocked: "desc" }, { isSystem: "desc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { permissions: true, users: { where: activeUsers } } },
    },
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    isLocked: r.isLocked,
    usersCount: r._count.users,
    permissionsCount: r.isLocked ? ALL_PERMISSIONS.length : r._count.permissions,
    createdAt: r.createdAt,
  }));
}

async function findRoleOrThrow(id: string) {
  const role = await db.role.findUnique({
    where: { id },
    include: {
      permissions: { select: { permission: { select: { name: true } } } },
      _count: { select: { users: { where: activeUsers } } },
    },
  });
  if (!role) throw new NotFoundError(msg("api.roleNotFound"));
  return role;
}

export async function getRole(id: string) {
  const role = await findRoleOrThrow(id);
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    isLocked: role.isLocked,
    usersCount: role._count.users,
    permissions: role.isLocked
      ? [...ALL_PERMISSIONS]
      : role.permissions.map((p) => p.permission.name).sort(),
  };
}

export type RoleDetails = Awaited<ReturnType<typeof getRole>>;

async function assertNameFree(name: string, excludeId?: string) {
  const taken = await db.role.findFirst({
    where: { name, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (taken) throw new ValidationError({ name: [msg("api.roleNameTaken")] });
}

export async function createRole(actor: CurrentUser, input: CreateRoleData) {
  await requireStepUp(actor, "roles.change");
  await assertNameFree(input.name);

  let permissions: string[] = [];
  let copiedFrom: string | null = null;
  if (input.copyFromRoleId) {
    const source = await db.role.findUnique({ where: { id: input.copyFromRoleId } });
    if (!source) throw new ValidationError({ copyFromRoleId: [msg("api.roleNotFound")] });
    permissions = (await getRole(source.id)).permissions;
    copiedFrom = source.name;
  }

  const permissionRows = await db.permission.findMany({
    where: { name: { in: permissions } },
    select: { id: true },
  });

  const role = await db.$transaction(async (tx) => {
    const created = await tx.role.create({
      data: {
        name: input.name,
        description: input.description ?? null,
        permissions: { create: permissionRows.map((p) => ({ permissionId: p.id })) },
      },
    });
    await logActivity(
      {
        action: "created",
        module: "roles",
        subject: { type: "Role", id: created.id, label: created.name },
        description: msg("activity.roles.created", { name: created.name }),
        changes: {
          name: { old: null, new: created.name },
          description: { old: null, new: created.description },
          ...(copiedFrom ? { copiedFrom: { old: null, new: copiedFrom } } : {}),
          ...(permissions.length ? { added: permissions } : {}),
        },
      },
      { tx, actor },
    );
    return created;
  });

  return getRole(role.id);
}

export async function updateRole(
  actor: CurrentUser,
  id: string,
  input: UpdateRoleData,
) {
  const role = await findRoleOrThrow(id);
  if (role.isLocked) throw new ForbiddenError(msg("api.roleLocked"));
  await assertNameFree(input.name, id);

  const changes = diffFields(
    { name: role.name, description: role.description },
    { name: input.name, description: input.description ?? null },
  );
  if (Object.keys(changes).length === 0) return getRole(id);

  await db.$transaction(async (tx) => {
    await tx.role.update({
      where: { id },
      data: { name: input.name, description: input.description ?? null },
    });
    await logActivity(
      {
        action: "updated",
        module: "roles",
        subject: { type: "Role", id, label: input.name },
        description: changes.name
          ? msg("activity.roles.renamed", { old: role.name, name: input.name })
          : msg("activity.roles.updated", { name: input.name }),
        changes,
      },
      { tx, actor },
    );
  });
  return getRole(id);
}

export async function setRolePermissions(
  actor: CurrentUser,
  id: string,
  requested: string[],
) {
  const role = await findRoleOrThrow(id);
  if (role.isLocked) throw new ForbiddenError(msg("api.roleLocked"));
  await requireStepUp(actor, "roles.change");

  const unknown = requested.filter((p) => !isValidPermission(p));
  if (unknown.length) {
    throw new ValidationError({
      permissions: unknown.map((p) => msg("api.unknownPermission", { name: p })),
    });
  }

  // Any action without `view` gets `view` added (same rule as the matrix UI).
  const next = normalizePermissions(requested);
  const current = role.permissions.map((p) => p.permission.name);
  const { added, removed } = diffPermissions(current, next);

  const permissionRows = await db.permission.findMany({
    where: { name: { in: next } },
    select: { id: true },
  });

  if (added.length || removed.length) {
    await db.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({
        data: permissionRows.map((p) => ({ roleId: id, permissionId: p.id })),
      });
      await logActivity(
        {
          action: "permissions_updated",
          module: "roles",
          subject: { type: "Role", id, label: role.name },
          description: msg("activity.roles.permissions_updated", {
            name: role.name,
            added: added.length,
            removed: removed.length,
          }),
          changes: { added, removed },
        },
        { tx, actor },
      );
    });
  }

  if (added.length) await monitor.onPermissionsAdded(actor, role.name, added);
  // Permissions are read from the database on every request, so users of
  // this role see the new menus on their next page load without a re-login.
  return {
    permissions: next,
    added,
    removed,
    usersAffected: role._count.users,
  };
}

export async function deleteRole(actor: CurrentUser, id: string) {
  await requireStepUp(actor, "roles.change");
  const role = await findRoleOrThrow(id);
  if (role.isLocked || role.isSystem) {
    throw new ForbiddenError(msg("api.systemRoleDelete"));
  }
  if (role._count.users > 0) {
    throw new ConflictError(msg("api.roleHasUsers", { count: role._count.users }));
  }

  await db.$transaction(async (tx) => {
    // Soft-deleted users still point at the role; move them to Viewer so the
    // foreign key allows the delete. Their history is kept.
    const leftovers = await tx.user.count({ where: { roleId: id } });
    if (leftovers) {
      const fallback = await tx.role.findFirst({
        where: { isSystem: true, isLocked: false },
        orderBy: { createdAt: "desc" },
      });
      if (fallback) {
        await tx.user.updateMany({ where: { roleId: id }, data: { roleId: fallback.id } });
      }
    }
    await tx.role.delete({ where: { id } });
    await logActivity(
      {
        action: "deleted",
        module: "roles",
        subject: { type: "Role", id, label: role.name },
        description: msg("activity.roles.deleted", { name: role.name }),
      },
      { tx, actor },
    );
  });
}

/** Groups, modules, labels and allowed actions for the matrix UI. */
export function permissionMatrix() {
  return Object.entries(ACCESS).map(([group, modules]) => ({
    group,
    modules: Object.entries(modules).map(([key, def]) => ({
      key,
      label: def.label,
      actions: [...def.actions],
    })),
  }));
}

/** Lightweight list for dropdowns (users list filter, user form). */
export function roleOptions() {
  return db.role.findMany({
    select: { id: true, name: true, description: true, isLocked: true },
    orderBy: [{ isLocked: "desc" }, { isSystem: "desc" }, { name: "asc" }],
  });
}

/** roleId → permission names, for the read-only summaries in the user pages. */
export async function rolePermissionMap(): Promise<Record<string, string[]>> {
  const roles = await db.role.findMany({
    select: {
      id: true,
      isLocked: true,
      permissions: { select: { permission: { select: { name: true } } } },
    },
  });
  return Object.fromEntries(
    roles.map((r) => [
      r.id,
      r.isLocked ? [...ALL_PERMISSIONS] : r.permissions.map((p) => p.permission.name),
    ]),
  );
}
