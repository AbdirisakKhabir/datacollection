export interface RoleSummary {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isLocked: boolean;
  usersCount: number;
  permissionsCount: number;
  createdAt: string;
}

export interface RoleDetails {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isLocked: boolean;
  usersCount: number;
  permissions: string[];
}
