import { fieldFetch } from "./api";
import { decryptInterview, isUnlocked } from "./crypto";
import { fieldDb, getMeta, setMeta, wipeAll, WAITING_STATES, type FieldAssignmentLocal, type InterviewLocal, type SurveyLocal } from "./db";
import { appSettings, type AppSettings } from "./app-settings";
import { deleteInterviewFiles, uploadInterviewFiles, withServerFileIds } from "./files";
import { FIELD_APP_VERSION } from "./version";

/**
 * The phone's sync engine (spec §7). Safe to run from the page and from the
 * service worker (Background Sync): one run at a time thanks to a lock in
 * IndexedDB. Interviews move QUEUED → SENDING → SENT / NEEDS_ATTENTION; a
 * dropped connection puts them back to QUEUED, and the server's
 * clientResponseId check makes a repeated upload harmless.
 */

export const SYNC_LOCK_MS = 2 * 60_000;
/** Default; the live value is Settings › Field app › keep sent interviews. */
export const SENT_KEEP_DAYS = 7;
export const SYNC_EVENT = "field-sync";

export interface SyncResult {
  state: "done" | "busy" | "offline" | "no-login" | "login-required" | "wiped" | "signed-out" | "error";
  sent: number;
  refused: number;
}

type DownloadBody = {
  serverTime: string;
  assignments: FieldAssignmentLocal[];
  removedAssignmentIds: string[];
  surveys: (Omit<SurveyLocal, "definition" | "downloadedAt"> & { definition: SurveyLocal["definition"] | null })[];
  regions: { id: string; name: string; code: string }[];
  quotas: { surveyId: string; regionId: string; target: number; achieved: number; at: string }[];
  settings?: Partial<AppSettings>;
};

/** Tell open pages (and other tabs) that local data changed. */
export function announce(detail: Record<string, unknown> = {}) {
  try {
    const ch = new BroadcastChannel(SYNC_EVENT);
    ch.postMessage(detail);
    ch.close();
  } catch {
    /* not supported */
  }
}

async function acquireLock(): Promise<boolean> {
  const db = fieldDb();
  return db.transaction("rw", db.meta, async () => {
    const lock = (await db.meta.get("syncLock"))?.value as number | undefined;
    if (lock && lock > Date.now()) return false;
    await db.meta.put({ key: "syncLock", value: Date.now() + SYNC_LOCK_MS });
    return true;
  });
}

const releaseLock = () => fieldDb().meta.delete("syncLock");

/** Smaller batches on slow networks. */
function batchSize() {
  const c = (globalThis.navigator as Navigator & { connection?: { effectiveType?: string } })?.connection;
  return c?.effectiveType === "slow-2g" || c?.effectiveType === "2g" ? 5 : c?.effectiveType === "3g" ? 10 : 25;
}

/** What the server receives for one interview (spec §7.3). */
export function toUpload(i: InterviewLocal) {
  return {
    clientResponseId: i.localId,
    assignmentId: i.assignmentId,
    surveyId: i.surveyId,
    versionId: i.versionId,
    language: i.language,
    consent: i.consent,
    respondent: i.respondent,
    answers: Object.entries(i.answers).map(([key, a]) => ({ key, value: a.value, other: a.other ?? null, status: a.status, answeredAt: a.answeredAt })),
    path: i.path,
    outcome: i.outcome === "DRAFT" ? "STOPPED" : i.outcome,
    stopReason: i.stopReason ?? null,
    noGpsReason: i.noGpsReason ?? null,
    gpsStart: i.gpsStart ?? null,
    gpsEnd: i.gpsEnd ?? null,
    startedAt: i.startedAt,
    completedAt: i.completedAt ?? null,
    deviceTimeAtSend: new Date().toISOString(),
    appVersion: FIELD_APP_VERSION,
  };
}

/** Saves what the server sent: assignments, survey versions, regions, quotas, clock. */
export async function applyDownload(body: DownloadBody) {
  const db = fieldDb();
  const now = new Date().toISOString();
  await db.transaction("rw", [db.assignments, db.surveys, db.regions, db.quotas, db.meta], async () => {
    await db.assignments.clear();
    await db.assignments.bulkPut(body.assignments);
    for (const s of body.surveys) {
      const existing = await db.surveys.get(s.versionId);
      if (s.definition) await db.surveys.put({ ...s, definition: s.definition, downloadedAt: now });
      else if (existing) await db.surveys.put({ ...existing, status: s.status, settings: s.settings, title: s.title });
    }
    // The survey status is per survey: keep older versions' status in step.
    for (const s of body.surveys) await db.surveys.where("surveyId").equals(s.surveyId).modify({ status: s.status });
    await db.regions.clear();
    await db.regions.bulkPut(body.regions);
    await db.quotas.clear();
    await db.quotas.bulkPut(body.quotas);
    await db.meta.put({ key: "lastChangesAt", value: body.serverTime });
    if (body.settings) await db.meta.put({ key: "appSettings", value: body.settings });
    await db.meta.put({ key: "clockOffsetSec", value: Math.round((Date.now() - Date.parse(body.serverTime)) / 1000) });
  });
}

async function storageUsedMb() {
  try {
    const e = await navigator.storage.estimate();
    return e.usage ? Math.round(e.usage / 1_048_576) : null;
  } catch {
    return null;
  }
}

/** Deletes interviews sent more than 7 days ago, keeps 20 log lines. */
async function cleanup() {
  const db = fieldDb();
  const cutoff = new Date(Date.now() - (await appSettings()).keepSentDays * 86_400_000).toISOString();
  await db.interviews.where("sentAt").below(cutoff).filter((i) => i.syncState === "SENT").delete();
  const ids = (await db.syncLog.orderBy("id").reverse().offset(20).primaryKeys()) as number[];
  if (ids.length) await db.syncLog.bulkDelete(ids);
}

async function log(result: string, sent: number, refused: number) {
  await fieldDb().syncLog.add({ at: new Date().toISOString(), result, sent, refused });
}

async function upload(): Promise<{ sent: number; refused: number; failed: boolean; action?: string | null }> {
  const db = fieldDb();
  let sent = 0;
  let refused = 0;
  let action: string | null | undefined;
  for (let round = 0; round < 200; round++) {
    // SENDING left over from a crash goes again (the server ignores duplicates).
    // Answers are encrypted on the phone: only an unlocked app (key in memory) can send them.
    if (!isUnlocked()) break;
    const stored = await db.interviews.where("syncState").anyOf(WAITING_STATES).limit(batchSize()).toArray();
    if (!stored.length) break;
    const decrypted = (await Promise.all(stored.map((i) => decryptInterview(i)))) as InterviewLocal[];
    // Files first: answers must carry the server's file ids.
    const batch: InterviewLocal[] = [];
    for (const i of decrypted) {
      const map = await uploadInterviewFiles(i);
      if (!map) return { sent, refused, failed: true };
      batch.push(withServerFileIds(i, map));
    }
    await db.interviews.bulkUpdate(batch.map((i) => ({ key: i.localId, changes: { syncState: "SENDING" as const } })));
    const waiting = await db.interviews.where("syncState").anyOf(WAITING_STATES).count();
    const res = await fieldFetch<{ results: { clientResponseId: string; result: string; message?: string }[]; token?: string }>("/api/field/sync/interviews", {
      body: { interviews: batch.map(toUpload), waitingCount: waiting },
    });
    if (!res.ok || !res.body.results) {
      await db.interviews.bulkUpdate(batch.map((i) => ({ key: i.localId, changes: { syncState: "QUEUED" as const } })));
      return { sent, refused, failed: true, action: res.body.action };
    }
    if (res.body.token) await setMeta("token", res.body.token);
    action = res.body.action;
    const now = new Date().toISOString();
    for (const r of res.body.results) {
      if (r.result === "accepted" || r.result === "duplicate") {
        await db.interviews.update(r.clientResponseId, { syncState: "SENT", sentAt: now, syncError: undefined });
        await deleteInterviewFiles([r.clientResponseId]);
        sent++;
      } else {
        await db.interviews.update(r.clientResponseId, { syncState: "NEEDS_ATTENTION", syncError: r.message ?? "" });
        refused++;
      }
    }
    announce({ type: "progress" });
  }
  return { sent, refused, failed: false, action };
}

/**
 * One full sync: upload waiting interviews, download changes, heartbeat,
 * and obey sign-out / block. Never deletes unsent interviews except when
 * the device was blocked (lost or stolen).
 */
export async function runSync(options: { reason?: string } = {}): Promise<SyncResult> {
  void options;
  if (!(await getMeta<string>("token"))) return { state: "no-login", sent: 0, refused: 0 };
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { state: "offline", sent: 0, refused: 0 };
  if (!(await acquireLock())) return { state: "busy", sent: 0, refused: 0 };
  let result: SyncResult = { state: "done", sent: 0, refused: 0 };
  try {
    const up = await upload();
    result = { state: up.failed ? "error" : "done", sent: up.sent, refused: up.refused };

    if (await getMeta<boolean>("needsLogin")) {
      result.state = "login-required";
    } else {
      const versions = (await fieldDb().surveys.toCollection().primaryKeys()) as string[];
      const since = await getMeta<string>("lastChangesAt");
      const q = new URLSearchParams({ versions: versions.join(","), ...(since ? { since } : {}) });
      const down = await fieldFetch<DownloadBody>(`/api/field/changes?${q}`);
      if (down.ok) await applyDownload(down.body);
      else if (down.status === 0) result.state = "error";

      const waiting = await fieldDb().interviews.where("syncState").anyOf(WAITING_STATES).count();
      const hb = await fieldFetch<{ clockOffsetSec: number | null }>("/api/field/heartbeat", {
        body: { appVersion: FIELD_APP_VERSION, waitingCount: waiting, storageUsedMb: await storageUsedMb(), deviceTime: new Date().toISOString() },
      });
      const action = hb.body.action ?? down.body.action;
      if (action === "WIPE" || hb.body.code === "WIPE" || down.body.code === "WIPE") {
        await wipeAll();
        result.state = "wiped";
      } else if (action === "SIGN_OUT" && waiting === 0) {
        await fieldFetch("/api/field/heartbeat", { body: { deviceTime: new Date().toISOString(), signedOut: true } });
        await wipeAll();
        result.state = "signed-out";
      } else if (await getMeta<boolean>("needsLogin")) {
        result.state = "login-required";
      }
    }
    if (result.state !== "wiped" && result.state !== "signed-out") {
      await cleanup();
      await log(result.state, result.sent, result.refused);
      if (result.state === "done") await setMeta("lastSyncAt", new Date().toISOString());
    }
    return result;
  } catch (e) {
    console.error("Sync failed", e);
    await log("error", result.sent, result.refused).catch(() => undefined);
    return { ...result, state: "error" };
  } finally {
    if (result.state !== "wiped" && result.state !== "signed-out") await releaseLock().catch(() => undefined);
    announce({ type: "done", state: result.state });
  }
}

/** Asks the service worker to sync later (Background Sync), when supported. */
export async function requestBackgroundSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    await (reg as ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } })?.sync?.register(SYNC_EVENT);
  } catch {
    /* not supported: the page syncs on its own */
  }
}
