export interface ActivityLogEntry {
  id: string;
  userId: string | null;
  userName: string;
  action: string;
  module: string;
  subjectType: string | null;
  subjectId: string | null;
  subjectLabel: string | null;
  description: string;
  changes: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { avatarUrl: string | null } | null;
}
