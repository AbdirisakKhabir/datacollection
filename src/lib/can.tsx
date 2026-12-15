"use client";

import type { Permission } from "@/server/access";
import { createContext, useCallback, useContext } from "react";

export interface ClientUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: { id: string; name: string; isLocked: boolean };
  permissions: Permission[];
  regionScope: "ALL" | "SELECTED";
  regionIds: string[];
}

const PermissionsContext = createContext<ClientUser | null>(null);

export function PermissionsProvider({
  user,
  children,
}: {
  user: ClientUser;
  children: React.ReactNode;
}) {
  return <PermissionsContext.Provider value={user}>{children}</PermissionsContext.Provider>;
}

export function useCurrentUser(): ClientUser {
  const user = useContext(PermissionsContext);
  if (!user) throw new Error("useCurrentUser must be used inside <PermissionsProvider>");
  return user;
}

/** `const can = useCan(); can("users.create")`. UI hint only; the server enforces. */
export function useCan() {
  const user = useContext(PermissionsContext);
  return useCallback(
    (permission: Permission) =>
      Boolean(user && (user.role.isLocked || user.permissions.includes(permission))),
    [user],
  );
}

export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const can = useCan();
  return <>{can(permission) ? children : fallback}</>;
}
