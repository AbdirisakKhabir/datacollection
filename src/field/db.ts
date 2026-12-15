import Dexie, { type Table } from "dexie";
import type { SurveyDefinition } from "@/shared/survey-engine/types";

/** Data kept on the phone (spec §6). Works in the page and in the service worker. */

export interface GpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
  at: string;
}

export interface FieldAssignmentLocal {
  id: string;
  surveyId: string;
  versionId: string | null;
  surveyTitle: string;
  surveyStatus: string;
  regionId: string;
  areaName: string;
  area: { lat: number; lng: number; radiusM: number } | null;
  target: number;
  completedCount: number;
  startDate: string;
  endDate: string;
  gpsMode: "OFF" | "OPTIONAL" | "REQUIRED";
  instructions: string | null;
  status: string;
}

export interface SurveyLocal {
  versionId: string;
  surveyId: string;
  code: string;
  title: string;
  status: string;
  settings: { askCustomerType: "OFF" | "OPTIONAL" | "REQUIRED"; askPhone: "OFF" | "OPTIONAL" | "REQUIRED"; showBackButton: boolean };
  definition: SurveyDefinition;
  downloadedAt: string;
}

export type SyncState = "LOCAL" | "QUEUED" | "SENDING" | "SENT" | "NEEDS_ATTENTION";
export type Outcome = "DRAFT" | "COMPLETED" | "REFUSED" | "STOPPED";

export interface LocalAnswer {
  value?: unknown;
  other?: string;
  status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN";
  answeredAt: string;
}

export interface InterviewLocal {
  localId: string;
  assignmentId: string;
  surveyId: string;
  versionId: string;
  language: string;
  respondent: { regionId: string; customerType?: "prepaid" | "postpaid"; phone?: string };
  consent: boolean;
  answers: Record<string, LocalAnswer>;
  path: string[];
  /** Where the interview is (step / question), for Continue. */
  step: string;
  outcome: Outcome;
  stopReason?: string;
  noGpsReason?: string;
  outsideAreaM?: number;
  gpsStart?: GpsPoint;
  gpsEnd?: GpsPoint;
  startedAt: string;
  completedAt?: string;
  syncState: SyncState;
  syncError?: string;
  sentAt?: string;
  updatedAt: string;
}

export interface SyncLogEntry {
  id?: number;
  at: string;
  result: string;
  sent: number;
  refused: number;
}

/** A file for a File upload answer, encrypted until it is sent (then deleted with its interview). */
export interface FileLocal {
  id: string;
  interviewId: string;
  questionKey: string;
  name: string;
  size: number;
  type: string;
  enc: { iv: string; data: string };
  /** Id on the server once uploaded. */
  serverId?: string;
  createdAt: string;
}

export class FieldDB extends Dexie {
  meta!: Table<{ key: string; value: unknown }, string>;
  assignments!: Table<FieldAssignmentLocal, string>;
  surveys!: Table<SurveyLocal, string>;
  regions!: Table<{ id: string; name: string; code: string }, string>;
  quotas!: Table<{ surveyId: string; regionId: string; target: number; achieved: number; at: string }, [string, string]>;
  interviews!: Table<InterviewLocal, string>;
  syncLog!: Table<SyncLogEntry, number>;
  files!: Table<FileLocal, string>;

  constructor(name = "telesom-field") {
    super(name);
    this.version(1).stores({
      meta: "key",
      assignments: "id, surveyId",
      surveys: "versionId, surveyId",
      regions: "id",
      quotas: "[surveyId+regionId], surveyId",
      interviews: "localId, assignmentId, syncState, outcome, sentAt, updatedAt",
      syncLog: "++id, at",
    });
    this.version(2).stores({ files: "id, interviewId" });
  }
}

let instance: FieldDB | null = null;
export function fieldDb() {
  return (instance ??= new FieldDB());
}

/** Test hook. */
export function setFieldDb(db: FieldDB | null) {
  instance = db;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await fieldDb().meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  await fieldDb().meta.put({ key, value });
}

/** Everything goes (only called when nothing is waiting, or the device was blocked). */
export async function wipeAll() {
  const db = fieldDb();
  await Promise.all([db.meta.clear(), db.assignments.clear(), db.surveys.clear(), db.regions.clear(), db.quotas.clear(), db.interviews.clear(), db.syncLog.clear(), db.files.clear()]);
}

export const WAITING_STATES: SyncState[] = ["QUEUED", "SENDING"];

export async function waitingCount() {
  return fieldDb().interviews.where("syncState").anyOf(WAITING_STATES).count();
}
