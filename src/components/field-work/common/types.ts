export type AssignmentStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface AssignmentRow {
  id: string;
  batchId: string | null;
  survey: { id: string; code: string; title: string; status: string };
  agent: { id: string; name: string };
  region: { id: string; name: string };
  areaName: string;
  startDate: string;
  endDate: string;
  target: number;
  completedCount: number;
  status: AssignmentStatus;
  waitingOnPhones: number;
  lastSyncAt: string | null;
  flagged: number;
  overdue: boolean;
}

export interface Option {
  id: string;
  name: string;
}

export interface SurveyOption {
  id: string;
  code: string;
  title: string;
  status: string;
  startAt: string | null;
  endAt: string | null;
  regionIds: string[] | null; // null = all regions
}
