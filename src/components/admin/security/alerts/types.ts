export interface AlertRow {
  id: string;
  code: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  status: "OPEN" | "INVESTIGATING" | "RESOLVED" | "FALSE_ALARM";
  title: string;
  details: Record<string, unknown>;
  userId: string | null;
  userName: string | null;
  ipAddress: string | null;
  notes: { by: string; at: string; text: string }[] | null;
  handledBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export const SEVERITY_COLOR = { LOW: "gray", MEDIUM: "warning", HIGH: "error", CRITICAL: "error" } as const;
export const STATUS_COLOR = { OPEN: "error", INVESTIGATING: "warning", RESOLVED: "success", FALSE_ALARM: "gray" } as const;
