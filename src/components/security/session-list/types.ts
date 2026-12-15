export interface SessionRow {
  id: string;
  user: { id: string; name: string; email: string; role: string };
  device: string;
  ipAddress: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

/** "own": My sessions. "user": one user's sessions (admin). "all": Security Center. */
export type SessionListMode = "own" | "user" | "all";
