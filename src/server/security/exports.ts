import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors";
import { msg } from "../messages";
import { getSettings } from "../settings";
import { storage } from "../storage";
import { encryptBuffer, decryptBuffer } from "./crypto/keys";
import { assertExportsAllowed } from "./emergency";
import { requireStepUp } from "./step-up";

/**
 * Export controls (Phase 7 §9.2):
 * - step-up, the "disable exports" switch, a reason above the row limit,
 *   optional approval for exports with phone numbers;
 * - a watermark in every file ("Exported by … – Telesom Confidential");
 * - the file is stored encrypted and fetched once through a signed link
 *   that works for 10 minutes, then it is deleted.
 */

export const DOWNLOAD_MINUTES = 10;
export type ExportKind = "responses" | "results" | "crosstab" | "texts" | "primary" | "activity_log" | "access_report";

export interface ExportRequest {
  kind: ExportKind;
  rows: number;
  includesPhones?: boolean;
  surveyId?: string | null;
  /** From the query string (?reason=...), asked for by the UI above the row limit. */
  reason?: string | null;
}

/** Everything that must be true before an export file is built. Returns the watermark text. */
export async function exportGate(actor: CurrentUser, r: ExportRequest, now = new Date()) {
  await assertExportsAllowed();
  await requireStepUp(actor, "export");
  const s = await getSettings(["security.exportReasonRows", "security.exportPhoneApproval"]);
  const reason = r.reason?.trim().slice(0, 255) || null;
  if (r.rows > s["security.exportReasonRows"] && !reason) {
    throw new ConflictError(msg("api.exportReasonRequired", { rows: r.rows.toLocaleString("en"), limit: s["security.exportReasonRows"].toLocaleString("en") }), { code: "EXPORT_REASON_REQUIRED", rows: r.rows });
  }
  if (r.includesPhones && s["security.exportPhoneApproval"] && !actor.role.isLocked) {
    const approval = await db.exportApproval.findFirst({
      where: { requestedById: actor.id, status: "APPROVED", expiresAt: { gt: now }, scope: { path: "$.kind", equals: r.kind } },
      orderBy: { decidedAt: "desc" },
    });
    const scope = approval?.scope as { surveyId?: string | null } | undefined;
    if (!approval || (scope?.surveyId && scope.surveyId !== (r.surveyId ?? null))) {
      throw new ConflictError(msg("api.exportApprovalRequired"), { code: "EXPORT_APPROVAL_REQUIRED", kind: r.kind, surveyId: r.surveyId ?? null });
    }
    await db.exportApproval.update({ where: { id: approval.id }, data: { status: "USED" } });
  }
  // For the LARGE_EXPORT detector.
  await db.securityEvent.create({ data: { kind: "export", userId: actor.id, subject: r.kind, data: { rows: r.rows, surveyId: r.surveyId ?? null, reason } as Prisma.InputJsonValue, createdAt: now } });
  const { onExport } = await import("./monitor");
  await onExport(actor, r.rows, now);
  return { watermark: await watermarkText(actor, now), reason };
}

/** "Exported by Hodan Ali on 23 Nov 2026 11:40 – Telesom Confidential" (organisation time zone). */
export async function watermarkText(actor: Pick<CurrentUser, "name">, now = new Date()) {
  const s = await getSettings(["org.timeZone", "org.name"]);
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: s["org.timeZone"], day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).replace(",", "");
  return msg("security.watermark", { name: actor.name, when, org: s["org.name"] });
}

/** CSV watermark line (a comment), unless switched off in Settings › Security+. */
export async function csvWatermarkLine(watermark: string) {
  const { "security.csvWatermark": on } = await getSettings(["security.csvWatermark"]);
  return on ? `# ${watermark}\r\n` : "";
}

/* ------------------------------ expiring, single-use downloads ------------------------------ */

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}
const sign = (id: string, userId: string, exp: number) => createHmac("sha256", secret()).update(`dl:${id}:${userId}:${exp}`).digest("base64url");

async function readAll(body: ReadableStream<Uint8Array> | Buffer | Uint8Array): Promise<Buffer> {
  if (Buffer.isBuffer(body)) return body;
  if (body instanceof Uint8Array) return Buffer.from(body);
  const chunks: Buffer[] = [];
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/** Stores the finished file (encrypted) and returns the link the browser opens. */
export async function deliverExport(actor: CurrentUser, file: { filename: string; contentType: string; body: ReadableStream<Uint8Array> | Buffer | Uint8Array; rows?: number }, now = new Date()) {
  const data = await readAll(file.body);
  const expiresAt = new Date(now.getTime() + DOWNLOAD_MINUTES * 60_000);
  const row = await db.exportDownload.create({
    data: { userId: actor.id, fileKey: "pending", filename: file.filename.slice(0, 200), contentType: file.contentType.slice(0, 120), rows: file.rows ?? 0, expiresAt, createdAt: now },
  });
  const fileKey = `exports/${row.id}.bin`;
  await storage().put(fileKey, encryptBuffer(data), "application/octet-stream");
  await db.exportDownload.update({ where: { id: row.id }, data: { fileKey } });
  const exp = expiresAt.getTime();
  return { downloadUrl: `/api/downloads/${row.id}?exp=${exp}&sig=${sign(row.id, actor.id, exp)}`, filename: row.filename, expiresAt };
}

/** GET /api/downloads/[id]: the owner, a valid signature, not expired, not used. Deleted after. */
export async function takeDownload(user: CurrentUser, id: string, exp: string | null, sig: string | null, now = new Date()) {
  await assertExportsAllowed();
  const row = await db.exportDownload.findUnique({ where: { id } });
  if (!row || row.userId !== user.id) throw new NotFoundError(msg("api.downloadGone"));
  const expected = Buffer.from(sign(row.id, user.id, row.expiresAt.getTime()));
  const given = Buffer.from(sig ?? "");
  if (Number(exp) !== row.expiresAt.getTime() || given.length !== expected.length || !timingSafeEqual(given, expected)) throw new ForbiddenError(msg("api.downloadGone"));
  if (row.expiresAt <= now) throw new NotFoundError(msg("api.downloadGone"));
  // Single use: only the first request wins.
  const claimed = await db.exportDownload.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
  if (!claimed.count) throw new NotFoundError(msg("api.downloadGone"));
  const stored = await storage().get(row.fileKey);
  await storage().delete(row.fileKey);
  if (!stored) throw new NotFoundError(msg("api.downloadGone"));
  return { data: decryptBuffer(stored), filename: row.filename, contentType: row.contentType };
}

/** Nightly / every few minutes: remove expired or used export files. */
export async function deleteExpiredDownloads(now = new Date()) {
  const rows = await db.exportDownload.findMany({ where: { OR: [{ expiresAt: { lte: now } }, { usedAt: { not: null } }] }, select: { id: true, fileKey: true, usedAt: true } });
  for (const r of rows) await storage().delete(r.fileKey).catch(() => undefined);
  if (rows.length) await db.exportDownload.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  return rows.length;
}

/** Content-Disposition with a safe ASCII name and the UTF-8 one. */
export function attachmentHeader(filename: string) {
  const ascii = filename.replace(/[^\w.\- ]+/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
