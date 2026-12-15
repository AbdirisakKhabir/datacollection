/** Shapes the users API returns (dates arrive as ISO strings). */
export type UserStatus = "ACTIVE" | "INACTIVE" | "LOCKED";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  language: "EN" | "SO";
  regionScope: "ALL" | "SELECTED";
  avatarUrl: string | null;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdAt: string;
  updatedAt: string;
  role: { id: string; name: string; isLocked: boolean; description: string | null };
  regions: { id: string; name: string; code: string }[];
}

export interface UserDetailsData extends UserRow {
  createdBy: { id: string; name: string } | null;
}

export interface RoleOption {
  id: string;
  name: string;
  description: string | null;
  isLocked: boolean;
}

export interface RegionOption {
  id: string;
  name: string;
  code: string;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; perPage: number; total: number; lastPage: number };
}
