import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import type { db as Db, Tx } from "../db";

/**
 * Tamper-evident activity log (Phase 7 §8.3). Each row's hash is
 * SHA-256(its own fields + the previous row's hash), in `seq` order. The
 * one-row head table is locked (SELECT … FOR UPDATE) while a row is added,
 * so the chain stays in order. Editing, deleting or inserting rows behind
 * the app's back breaks the chain at that row; verifyChain() finds it.
 */

export interface ChainFields {
  id: string;
  userId: string | null;
  userName: string;
  action: string;
  module: string;
  subjectType: string | null;
  subjectId: string | null;
  subjectLabel: string | null;
  description: string;
  changes: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

/** JSON with sorted keys (MySQL reorders JSON object keys, so the hash must not depend on order). */
export function canonical(value: unknown): string {
  if (value === undefined || value === null) return "null";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function rowHash(r: ChainFields, prevHash: string | null): string {
  const fields = [r.id, r.userId, r.userName, r.action, r.module, r.subjectType, r.subjectId, r.subjectLabel, r.description, r.changes ?? null, r.ipAddress, r.userAgent, r.createdAt.toISOString(), prevHash];
  return createHash("sha256").update(canonical(fields)).digest("hex");
}

/** A cuid-shaped id ("c" + 24 base-36 characters), made before the insert so it is part of the hash. */
export function newLogId() {
  const time = Date.now().toString(36).padStart(9, "0").slice(-9);
  const rand = [...randomBytes(15)].map((b) => (b % 36).toString(36)).join("");
  return `c${time}${rand}`.slice(0, 25);
}

type LogData = Omit<ChainFields, "id" | "createdAt"> & { changes?: Prisma.InputJsonValue | undefined };

/** Adds one row to the chain. Runs inside `tx` (the caller's transaction) or its own. */
export async function appendLog(client: typeof Db, data: LogData, tx?: Tx) {
  const run = async (t: Tx) => {
    const heads = await t.$queryRaw<{ lastSeq: number; hash: string | null }[]>`SELECT lastSeq, hash FROM log_chain_head WHERE id = 1 FOR UPDATE`;
    let head = heads[0];
    if (!head) {
      await t.$executeRaw`INSERT IGNORE INTO log_chain_head (id, lastSeq, hash) VALUES (1, 0, NULL)`;
      head = (await t.$queryRaw<{ lastSeq: number; hash: string | null }[]>`SELECT lastSeq, hash FROM log_chain_head WHERE id = 1 FOR UPDATE`)[0];
    }
    const id = newLogId();
    const createdAt = new Date();
    const hash = rowHash({ ...data, changes: data.changes ?? null, id, createdAt }, head.hash);
    const row = await t.activityLog.create({ data: { ...data, changes: data.changes, id, createdAt, prevHash: head.hash, hash } });
    await t.logChainHead.update({ where: { id: 1 }, data: { lastSeq: row.seq, hash } });
    return row;
  };
  return tx ? run(tx) : client.$transaction(run);
}

/* ------------------------------ verification ------------------------------ */

type StoredRow = ChainFields & { seq: number; prevHash: string | null; hash: string | null };

/** Pure check of consecutive rows (seq order), starting after `prev`. */
export function verifyRows(rows: StoredRow[], prev: string | null): { ok: boolean; brokenSeq: number | null; last: string | null } {
  let last = prev;
  for (const r of rows) {
    if (!r.hash || r.prevHash !== last || rowHash(r, last) !== r.hash) return { ok: false, brokenSeq: r.seq, last };
    last = r.hash;
  }
  return { ok: true, brokenSeq: null, last };
}

const SELECT = { id: true, seq: true, userId: true, userName: true, action: true, module: true, subjectType: true, subjectId: true, subjectLabel: true, description: true, changes: true, ipAddress: true, userAgent: true, createdAt: true, prevHash: true, hash: true } as const;

export interface ChainCheck {
  ok: boolean;
  checked: number;
  firstBrokenSeq: number | null;
  lastSeq: number;
  lastHash: string | null;
  checkedAt: string;
}

/** Walks the whole chain (in batches) and compares the end with the head row. */
export async function verifyChain(client: typeof Db, batch = 2000): Promise<ChainCheck> {
  let prev: string | null = null;
  let after = 0;
  let checked = 0;
  let lastSeq = 0;
  for (;;) {
    const rows: StoredRow[] = await client.activityLog.findMany({ where: { seq: { gt: after } }, orderBy: { seq: "asc" }, take: batch, select: SELECT });
    if (!rows.length) break;
    const r = verifyRows(rows, prev);
    if (!r.ok) return { ok: false, checked: checked + rows.findIndex((x) => x.seq === r.brokenSeq), firstBrokenSeq: r.brokenSeq, lastSeq, lastHash: prev, checkedAt: new Date().toISOString() };
    checked += rows.length;
    prev = r.last;
    after = lastSeq = rows[rows.length - 1].seq;
  }
  const head = await client.logChainHead.findUnique({ where: { id: 1 } });
  // Rows removed from the end: the head still remembers the real last row.
  if (head && (head.lastSeq !== lastSeq || head.hash !== prev)) {
    return { ok: false, checked, firstBrokenSeq: Math.min(head.lastSeq, lastSeq + 1), lastSeq, lastHash: prev, checkedAt: new Date().toISOString() };
  }
  return { ok: true, checked, firstBrokenSeq: null, lastSeq, lastHash: prev, checkedAt: new Date().toISOString() };
}

/**
 * Deploy step (needs UPDATE rights on activity_logs, i.e. the migration
 * user): hashes the rows written before the chain existed. Does nothing once
 * the chain has started.
 */
export async function sealLegacyRows(client: typeof Db, batch = 2000) {
  const head = await client.logChainHead.findUnique({ where: { id: 1 } });
  if (head && head.lastSeq > 0) return { sealed: 0, alreadyStarted: true };
  let prev: string | null = null;
  let after = 0;
  let sealed = 0;
  for (;;) {
    const rows: StoredRow[] = await client.activityLog.findMany({ where: { seq: { gt: after } }, orderBy: { seq: "asc" }, take: batch, select: SELECT });
    if (!rows.length) break;
    for (const r of rows) {
      const hash = rowHash(r, prev);
      await client.activityLog.update({ where: { id: r.id }, data: { prevHash: prev, hash } });
      prev = hash;
      after = r.seq;
      sealed++;
    }
  }
  await client.logChainHead.upsert({ where: { id: 1 }, update: { lastSeq: after, hash: prev }, create: { id: 1, lastSeq: after, hash: prev } });
  return { sealed, alreadyStarted: false };
}
