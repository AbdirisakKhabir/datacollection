import type { ReportSection } from "@/lib/validation/report";

export interface ReportRow {
  id: string;
  title: string;
  subtitle: string | null;
  surveyId: string;
  language: string;
  filters: Record<string, unknown>;
  sections: ReportSection[];
  isShared: boolean;
  ownerId: string;
  owner: { id: string; name: string };
  survey: { id: string; code: string; title: string; status: string };
  schedules: { id: string; frequency: string; isActive: boolean; nextRunAt: string }[];
  runs: { id: string; createdAt: string; status: string; format: string }[];
  updatedAt: string;
}

export interface RunRow {
  id: string;
  reportId: string;
  scheduleId: string | null;
  format: "PDF" | "XLSX";
  status: "PENDING" | "RUNNING" | "SUCCESS" | "FAILED";
  attempts: number;
  fileSize: number | null;
  error: string | null;
  emailedTo: string[] | null;
  createdAt: string;
  finishedAt: string | null;
  expiresAt: string | null;
  available: boolean;
  report: { id: string; title: string; ownerId: string };
  requestedBy: { id: string; name: string } | null;
}

export interface ScheduleRow {
  id: string;
  reportId: string;
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  formats: ("PDF" | "XLSX")[];
  recipientUserIds: string[];
  externalEmails: string[] | null;
  stopWhenClosed: boolean;
  endsAt: string | null;
  isActive: boolean;
  nextRunAt: string;
  ownerId: string;
  owner: { id: string; name: string };
  report: { id: string; title: string; survey: { code: string; status: string } };
  runs: { id: string; status: string; createdAt: string; error: string | null }[];
}

export interface UserOption {
  id: string;
  name: string;
  email: string;
}
