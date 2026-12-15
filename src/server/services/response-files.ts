import { fileTypeFromBuffer } from "file-type";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { NotFoundError, ValidationError } from "../errors";
import { logger } from "../logger";
import { msg } from "../messages";
import { getSetting } from "../settings";
import { storage } from "../storage";
import { LIMITS } from "../survey-engine";

/**
 * Files sent with File upload answers (images and PDF only).
 *
 * - The type comes from the file's bytes, never its name or the browser.
 * - Files are stored under random names in private storage (never public/)
 *   and are only served to staff through a Route Handler that checks the
 *   response's permissions.
 * - Web uploads belong to the respondent's response from the start; field
 *   uploads wait (deviceId + clientResponseId) until their interview syncs.
 * - An answer can only point at files of its own response and question.
 */

export const RESPONSE_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Uploads one (response, question) may have stored, removed ones included. */
const MAX_STORED_PER_QUESTION = LIMITS.MAX_FILES * 3;

type Owner = { responseId: string } | { deviceId: string; clientResponseId: string };

export interface StoredFile {
  id: string;
  name: string;
  size: number;
  type: string;
}

/** Keeps a readable name without paths or control characters. */
export function safeFileName(name: string, ext: string) {
  const base = (name.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f"<>|*?:]/g, "")
    .replace(/\.[^.]*$/, "")
    .trim()
    .slice(0, 100);
  return `${base || "file"}.${ext}`;
}

export async function checkResponseFile(buf: Buffer): Promise<{ mime: string; ext: string }> {
  const maxMb = await getSetting("public.fileMaxMb");
  if (buf.length === 0) throw new ValidationError({ file: [msg("validation.required")] }, msg("validation.required"));
  if (buf.length > maxMb * 1024 * 1024) throw new ValidationError({ file: [msg("api.fileTooLarge", { max: maxMb })] }, msg("api.fileTooLarge", { max: maxMb }));
  const detected = await fileTypeFromBuffer(buf);
  const ext = detected ? RESPONSE_FILE_TYPES[detected.mime] : undefined;
  if (!detected || !ext) throw new ValidationError({ file: [msg("api.fileType")] }, msg("api.fileType"));
  return { mime: detected.mime, ext };
}

/** Checks and stores one upload; returns what the form shows. */
export async function storeResponseFile(input: { buf: Buffer; name: string; surveyId: string; questionKey: string; owner: Owner }): Promise<StoredFile> {
  const { mime, ext } = await checkResponseFile(input.buf);
  const ownerWhere = "responseId" in input.owner ? { responseId: input.owner.responseId } : { deviceId: input.owner.deviceId, clientResponseId: input.owner.clientResponseId };
  const count = await db.responseFile.count({ where: { ...ownerWhere, questionKey: input.questionKey } });
  if (count >= MAX_STORED_PER_QUESTION) throw new ValidationError({ file: [msg("api.tooManyFiles")] }, msg("api.tooManyFiles"));

  const { createHash, randomBytes } = await import("node:crypto");
  const storageKey = `responses/${input.surveyId}/${randomBytes(16).toString("hex")}.${ext}`;
  await storage().put(storageKey, input.buf, mime);
  const row = await db.responseFile.create({
    data: {
      ...ownerWhere,
      surveyId: input.surveyId,
      questionKey: input.questionKey,
      fileName: safeFileName(input.name, ext),
      mimeType: mime,
      size: input.buf.length,
      sha256: createHash("sha256").update(input.buf).digest("hex"),
      storageKey,
    },
    select: { id: true, fileName: true, size: true, mimeType: true },
  });
  return { id: row.id, name: row.fileName, size: row.size, type: row.mimeType };
}

/** The files an answer may use: those of this response and question. Unknown ids are dropped. */
export async function ownFileIds(client: Prisma.TransactionClient | typeof db, responseId: string, questionKey: string, ids: string[]) {
  if (!ids.length) return [];
  const rows = await client.responseFile.findMany({ where: { id: { in: ids }, responseId, questionKey }, select: { id: true } });
  const found = new Set(rows.map((r) => r.id));
  return ids.filter((id) => found.has(id));
}

/** Field interview synced: its waiting files join the new response. Returns the ids that were found. */
export async function attachFieldFiles(tx: Prisma.TransactionClient, input: { responseId: string; deviceId: string; clientResponseId: string; questionKey: string; ids: string[] }) {
  if (!input.ids.length) return [];
  const where = { id: { in: input.ids }, deviceId: input.deviceId, clientResponseId: input.clientResponseId, questionKey: input.questionKey, responseId: null };
  const rows = await tx.responseFile.findMany({ where, select: { id: true } });
  if (rows.length) await tx.responseFile.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { responseId: input.responseId } });
  const found = new Set(rows.map((r) => r.id));
  return input.ids.filter((id) => found.has(id));
}

/** Names and sizes for answers that hold file ids (response details, exports). */
export async function fileSummaries(ids: string[]): Promise<Map<string, StoredFile>> {
  if (!ids.length) return new Map();
  const rows = await db.responseFile.findMany({ where: { id: { in: ids } }, select: { id: true, fileName: true, size: true, mimeType: true } });
  return new Map(rows.map((r) => [r.id, { id: r.id, name: r.fileName, size: r.size, type: r.mimeType }]));
}

/** One file for download; the caller has already checked access to the response. */
export async function readResponseFile(responseId: string, fileId: string) {
  const row = await db.responseFile.findFirst({ where: { id: fileId, responseId } });
  if (!row) throw new NotFoundError(msg("api.notFound"));
  const data = await storage().get(row.storageKey);
  if (!data) throw new NotFoundError(msg("api.notFound"));
  return { data, name: row.fileName, type: row.mimeType };
}

/** For the public upload: the question must be a File upload question of this response's version. */
export function assertFileQuestion(questionType: string | undefined) {
  if (questionType !== "FILE_UPLOAD") throw new NotFoundError(msg("api.notFound"));
}

/**
 * Removes files nobody points at: field uploads whose interview never came
 * (after `pendingDays`) and web uploads the respondent replaced or removed
 * (after a week, so a respondent can still come back). Run daily by cron.
 */
export async function purgeOrphanFiles(now = new Date(), pendingDays = 30) {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const pendingCutoff = new Date(now.getTime() - pendingDays * 86_400_000);
  const pending = await db.responseFile.findMany({ where: { responseId: null, createdAt: { lt: pendingCutoff } }, select: { id: true, storageKey: true }, take: 5000 });

  const attached = await db.responseFile.findMany({
    where: { responseId: { not: null }, createdAt: { lt: weekAgo } },
    select: { id: true, storageKey: true, responseId: true, questionKey: true },
    take: 20_000,
  });
  const answers = attached.length
    ? await db.answer.findMany({
        where: { questionType: "FILE_UPLOAD", status: "ANSWERED", responseId: { in: [...new Set(attached.map((f) => f.responseId!))] } },
        select: { responseId: true, questionKey: true, valueOptions: true },
      })
    : [];
  const used = new Set(answers.flatMap((a) => ((a.valueOptions as string[] | null) ?? []).map((id) => `${a.responseId}|${a.questionKey}|${id}`)));
  const unused = attached.filter((f) => !used.has(`${f.responseId}|${f.questionKey}|${f.id}`));

  const gone = [...pending, ...unused];
  for (const f of gone) await storage().delete(f.storageKey).catch((e) => logger.warn({ err: e }, "response file delete failed"));
  if (gone.length) await db.responseFile.deleteMany({ where: { id: { in: gone.map((f) => f.id) } } });
  return { removed: gone.length };
}

/** Deletes the stored bytes of the files of responses about to be deleted (rows go with the cascade). */
export async function deleteFilesOfResponses(where: Prisma.ResponseWhereInput) {
  const rows = await db.responseFile.findMany({ where: { response: where }, select: { storageKey: true } });
  for (const f of rows) await storage().delete(f.storageKey).catch((e) => logger.warn({ err: e }, "response file delete failed"));
  return rows.length;
}
