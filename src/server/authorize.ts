import { cache } from "react";
import {
  ALL_PERMISSIONS,
  getModule,
  isValidPermission,
  parsePermission,
  type Permission,
} from "./access";
import { auth } from "./auth";
import { db } from "./db";
import { ForbiddenError, UnauthorizedError } from "./errors";
import { msg } from "./messages";
import { validateSession } from "./security/sessions";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  language: "EN" | "SO";
  mustChangePassword: boolean;
  role: { id: string; name: string; isLocked: boolean };
  permissions: Permission[];
  regionScope: "ALL" | "SELECTED";
  regionIds: string[];
  /** The web session row (Phase 7 §3.1); null for field devices and scripts. */
  sessionId: string | null;
  /** When the password was last confirmed in this session (step-up, §3.4). */
  stepUpAt: Date | null;
}

/**
 * Loads a user for a session and rejects it when the user is deleted,
 * inactive or locked, or the token's sessionVersion is out of date.
 */
export async function loadCurrentUser(
  userId: string,
  sessionVersion: number,
): Promise<CurrentUser | null> {
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      language: true,
      status: true,
      lockedUntil: true,
      deletedAt: true,
      sessionVersion: true,
      mustChangePassword: true,
      regionScope: true,
      regions: { select: { regionId: true } },
      role: {
        select: {
          id: true,
          name: true,
          isLocked: true,
          permissions: { select: { permission: { select: { name: true } } } },
        },
      },
    },
  });

  if (!user || user.deletedAt) return null;
  if (user.status === "INACTIVE") return null;
  if (user.status === "LOCKED" && (!user.lockedUntil || user.lockedUntil > new Date())) {
    return null;
  }
  if (user.sessionVersion !== sessionVersion) return null;

  const permissions = user.role.isLocked
    ? [...ALL_PERMISSIONS]
    : user.role.permissions
        .map((rp) => rp.permission.name)
        .filter(isValidPermission);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    language: user.language,
    mustChangePassword: user.mustChangePassword,
    role: { id: user.role.id, name: user.role.name, isLocked: user.role.isLocked },
    permissions,
    regionScope: user.regionScope,
    regionIds: user.regions.map((r) => r.regionId),
    sessionId: null,
    stepUpAt: null,
  };
}

/** The signed-in user, loaded once per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  if (!session?.userId) return null;
  // The session row: revoked, absolute limit, idle limit (Settings › Security).
  const live = await validateSession(session.sessionId, session.userId);
  if (!live) return null;
  const user = await loadCurrentUser(session.userId, session.sessionVersion);
  return user ? { ...user, sessionId: live.id, stepUpAt: live.stepUpAt } : null;
});

export function can(user: CurrentUser | null | undefined, permission: Permission) {
  if (!user) return false;
  return user.role.isLocked || user.permissions.includes(permission);
}

interface RequireOptions {
  /** Let users who still must change their password through. */
  allowPasswordChange?: boolean;
}

/** Throws 401 when nobody is signed in. */
export async function requireUser(options: RequireOptions = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError(msg("api.unauthorized"));
  if (user.mustChangePassword && !options.allowPasswordChange) {
    throw new ForbiddenError(msg("api.mustChangePassword"));
  }
  return user;
}

export function forbiddenMessage(permission: Permission) {
  const { module, action } = parsePermission(permission);
  return msg("api.forbidden", {
    action: msg(`api.actionVerbs.${action}`),
    module: (getModule(module)?.label ?? module).toLowerCase(),
  });
}

/** Throws 401 when signed out and 403 without the permission. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, permission)) throw new ForbiddenError(forbiddenMessage(permission));
  return user;
}
