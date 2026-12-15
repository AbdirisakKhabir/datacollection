import { openBytes, sealBytes } from "./crypto";
import { fieldDb, getMeta, type InterviewLocal } from "./db";

/**
 * File upload answers in the field app: the file is kept on the phone
 * (encrypted) and the answer holds its local id. Before the interview is
 * sent, each file is uploaded and the answer gets the server's id.
 */

export const FIELD_FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
/** The server checks the real limit (Settings); this stops obviously large files early. */
const MAX_BYTES = 10 * 1024 * 1024;

export class FieldFileError extends Error {
  constructor(public code: "type" | "size") {
    super(code);
  }
}

export async function saveLocalFile(interviewId: string, questionKey: string, file: File) {
  if (!FIELD_FILE_TYPES.includes(file.type)) throw new FieldFileError("type");
  if (file.size > MAX_BYTES) throw new FieldFileError("size");
  const id = crypto.randomUUID();
  const enc = await sealBytes(new Uint8Array(await file.arrayBuffer()));
  await fieldDb().files.put({ id, interviewId, questionKey, name: file.name.slice(0, 120), size: file.size, type: file.type, enc, createdAt: new Date().toISOString() });
  return { id, name: file.name, size: file.size };
}

/** Names and sizes of this interview's files (for the question screen and summary). */
export async function localFiles(interviewId: string) {
  const rows = await fieldDb().files.where("interviewId").equals(interviewId).toArray();
  return Object.fromEntries(rows.map((f) => [f.id, { id: f.id, name: f.name, size: f.size }]));
}

/** Uploads this interview's waiting files; returns local id → server id, or null when it failed. */
export async function uploadInterviewFiles(i: InterviewLocal): Promise<Map<string, string> | null> {
  const db = fieldDb();
  const wanted = new Set(Object.values(i.answers).flatMap((a) => (a.status === "ANSWERED" && Array.isArray(a.value) ? (a.value as unknown[]).map(String) : [])));
  const rows = (await db.files.where("interviewId").equals(i.localId).toArray()).filter((f) => wanted.has(f.id));
  const map = new Map<string, string>();
  const token = await getMeta<string>("token");
  for (const f of rows) {
    if (f.serverId) {
      map.set(f.id, f.serverId);
      continue;
    }
    const bytes = await openBytes(f.enc);
    const form = new FormData();
    form.set("surveyId", i.surveyId);
    form.set("versionId", i.versionId);
    form.set("questionKey", f.questionKey);
    form.set("clientResponseId", i.localId);
    form.set("file", new File([bytes as BlobPart], f.name, { type: f.type }));
    try {
      const res = await fetch("/api/field/files", { method: "POST", body: form, headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { file?: { id: string } };
      if (!res.ok || !body.file) {
        // A file the server refuses (type/size) is left out; the interview still goes.
        if (res.status === 422) continue;
        return null;
      }
      await db.files.update(f.id, { serverId: body.file.id });
      map.set(f.id, body.file.id);
    } catch {
      return null;
    }
  }
  return map;
}

/** The interview with file answers pointing at the server's ids. */
export function withServerFileIds(i: InterviewLocal, map: Map<string, string>): InterviewLocal {
  const answers = Object.fromEntries(
    Object.entries(i.answers).map(([key, a]) => {
      if (a.status !== "ANSWERED" || !Array.isArray(a.value) || !(a.value as unknown[]).some((v) => map.has(String(v)))) return [key, a];
      return [key, { ...a, value: (a.value as unknown[]).map(String).filter((v) => map.has(v)).map((v) => map.get(v)!) }];
    }),
  );
  return { ...i, answers };
}

/** Sent interviews don't keep their files on the phone. */
export async function deleteInterviewFiles(interviewIds: string[]) {
  if (interviewIds.length) await fieldDb().files.where("interviewId").anyOf(interviewIds).delete();
}
