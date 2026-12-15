export type ResponseStatus = "IN_PROGRESS" | "COMPLETED" | "ABANDONED" | "SCREENED_OUT";
export type QualityStatus = "OK" | "FLAGGED" | "APPROVED" | "REJECTED";

/** A list row as /api/responses returns it. */
export interface ResponseRow {
  id: string;
  number: number;
  ref: string;
  status: ResponseStatus;
  qualityStatus: QualityStatus;
  channel: string;
  language: string;
  customerType: string | null;
  phone: string | null;
  isTest: boolean;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number | null;
  survey: { id: string; code: string; title: string };
  region: { id: string; name: string } | null;
  shareLink: { id: string; name: string } | null;
  flags: number;
}

export interface ResponseAnswer {
  no: number;
  key: string;
  type: string;
  text: string;
  status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN";
  display: string | number | null;
  answeredAt: string | null;
  /** File upload questions: the files sent. */
  files?: { id: string; name: string; size: number; type: string }[];
}

export interface ResponseDetail {
  id: string;
  ref: string;
  survey: { id: string; code: string; title: string; defaultLanguage: string };
  versionNo: number | null;
  status: ResponseStatus;
  qualityStatus: QualityStatus;
  isTest: boolean;
  channel: string;
  language: string;
  region: { id: string; name: string } | null;
  customerType: string | null;
  phone: string | null;
  shareLink: { id: string; name: string; source: string } | null;
  deviceType: string | null;
  browser: string | null;
  startedAt: string;
  lastActivityAt: string;
  completedAt: string | null;
  durationSeconds: number | null;
  notes: string | null;
  reviewedBy: { id: string; name: string } | null;
  reviewedAt: string | null;
  rejectReason: string | null;
  flags: { code: string; reason: string; createdAt: string }[];
  field: FieldInfo | null;
  answers: ResponseAnswer[];
}

export interface ResponseSummary {
  started: number;
  completed: number;
  inProgress: number;
  abandoned: number;
  screenedOut: number;
  flagged: number;
  rejected: number;
  completionRate: number;
  avgDurationSeconds: number | null;
  byChannel: { channel: string; count: number }[];
  perDay: { day: string; count: number }[];
}

export interface Option {
  id: string;
  name: string;
}

export interface FieldInfo {
  agent: { id: string; name: string } | null;
  assignment: { id: string; areaName: string; area: { lat: number; lng: number; radiusM: number } | null } | null;
  device: { id: string; name: string; appVersion: string | null } | null;
  gpsStart: { lat: number; lng: number; accuracyM: number | null } | null;
  gpsEnd: { lat: number; lng: number; accuracyM: number | null } | null;
  deviceStartedAt: string | null;
  clockOffsetSec: number | null;
  receivedAt: string | null;
  stopReason: string | null;
}
