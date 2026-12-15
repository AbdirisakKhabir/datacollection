import type { db as Db } from "../db";
import { storage } from "../storage";
import { decrypt, decryptBuffer, encrypt, encryptBuffer, isEncryptedBuffer, keyIdOf, keyRing } from "./crypto/keys";
import { phoneHash } from "./crypto/field-crypto";

/**
 * Key rotation (Phase 7 §5.1): re-encrypts every value that isn't on the
 * current key, in batches. Safe to stop and run again (it only touches
 * values on an old key). After it reports 0 left, the old key can be
 * removed from ENCRYPTION_KEYS.
 */

type Counts = Record<string, number>;
/** On an old key, or in the Phase 6 format ("enc:v1:…"). */
const needs = (v: string | null | undefined) => Boolean(v) && keyIdOf(v!) !== null && !v!.startsWith(`${keyRing().current}:`);

export async function rotateKeys(db: typeof Db, options: { batch?: number; onProgress?: (what: string, n: number) => void } = {}): Promise<Counts> {
  const batch = options.batch ?? 500;
  const done: Counts = { settings: 0, userPhones: 0, responsePhones: 0, deviceKeys: 0, reportFiles: 0 };
  const re = (v: string) => encrypt(decrypt(v));

  // Secret settings: values stored as JSON strings.
  for (const row of await db.setting.findMany()) {
    if (typeof row.value === "string" && needs(row.value)) {
      await db.setting.update({ where: { key: row.key }, data: { value: re(row.value) } });
      done.settings++;
    }
  }

  const run = async <T extends { id: string }>(name: keyof typeof done, fetch: (after: string) => Promise<T[]>, fix: (row: T) => Promise<boolean>) => {
    let after = "";
    for (;;) {
      const rows = await fetch(after);
      if (!rows.length) break;
      for (const r of rows) if (await fix(r)) done[name]++;
      after = rows[rows.length - 1].id;
      options.onProgress?.(name, done[name]);
    }
  };

  await run("userPhones", (after) => db.user.findMany({ where: { id: { gt: after }, phoneEnc: { not: null } }, select: { id: true, phoneEnc: true }, orderBy: { id: "asc" }, take: batch }), async (u) => {
    if (!needs(u.phoneEnc)) return false;
    await db.user.update({ where: { id: u.id }, data: { phoneEnc: re(u.phoneEnc!) } });
    return true;
  });
  await run("responsePhones", (after) => db.response.findMany({ where: { id: { gt: after }, phoneEnc: { not: null } }, select: { id: true, phoneEnc: true }, orderBy: { id: "asc" }, take: batch }), async (r) => {
    if (!needs(r.phoneEnc)) return false;
    await db.response.update({ where: { id: r.id }, data: { phoneEnc: re(r.phoneEnc!) } });
    return true;
  });
  await run("deviceKeys", (after) => db.fieldDevice.findMany({ where: { id: { gt: after }, serverWrapKey: { not: null } }, select: { id: true, serverWrapKey: true }, orderBy: { id: "asc" }, take: batch }), async (d) => {
    if (!needs(d.serverWrapKey)) return false;
    await db.fieldDevice.update({ where: { id: d.id }, data: { serverWrapKey: re(d.serverWrapKey!) } });
    return true;
  });
  // Report files in storage (plain files from before Phase 7 get encrypted too).
  await run("reportFiles", (after) => db.reportRun.findMany({ where: { id: { gt: after }, filePath: { not: null } }, select: { id: true, filePath: true }, orderBy: { id: "asc" }, take: batch }), async (r) => {
    const data = await storage().get(r.filePath!);
    if (!data) return false;
    if (isEncryptedBuffer(data)) {
      const id = data.subarray(5, 5 + data[4]).toString();
      if (id === keyRing().current) return false;
    }
    await storage().put(r.filePath!, encryptBuffer(decryptBuffer(data)), "application/octet-stream");
    return true;
  });
  return done;
}

/** How many values are still on an old key (0 = the old key can go). */
export async function valuesOnOldKeys(db: typeof Db) {
  const current = keyRing().current;
  const like = { not: { startsWith: `${current}:` } };
  const [userPhones, responsePhones, devices] = await Promise.all([
    db.user.count({ where: { AND: [{ phoneEnc: { not: null } }, { phoneEnc: like }] } }),
    db.response.count({ where: { AND: [{ phoneEnc: { not: null } }, { phoneEnc: like }] } }),
    db.fieldDevice.count({ where: { AND: [{ serverWrapKey: { not: null } }, { serverWrapKey: like }] } }),
  ]);
  const settings = (await db.setting.findMany()).filter((s) => typeof s.value === "string" && needs(s.value)).length;
  return { settings, userPhones, responsePhones, devices };
}

/** A new BLIND_INDEX_KEY: recompute every phone hash (decrypting each number). */
export async function rebuildBlindIndex(db: typeof Db, batch = 500) {
  let users = 0;
  let responses = 0;
  let after = "";
  for (;;) {
    const rows = await db.user.findMany({ where: { id: { gt: after }, phoneEnc: { not: null } }, select: { id: true, phoneEnc: true }, orderBy: { id: "asc" }, take: batch });
    if (!rows.length) break;
    for (const r of rows) await db.user.update({ where: { id: r.id }, data: { phoneHash: phoneHash(decrypt(r.phoneEnc!)) } });
    users += rows.length;
    after = rows[rows.length - 1].id;
  }
  after = "";
  for (;;) {
    const rows = await db.response.findMany({ where: { id: { gt: after }, phoneEnc: { not: null } }, select: { id: true, phoneEnc: true }, orderBy: { id: "asc" }, take: batch });
    if (!rows.length) break;
    for (const r of rows) await db.response.update({ where: { id: r.id }, data: { phoneHash: phoneHash(decrypt(r.phoneEnc!)) } });
    responses += rows.length;
    after = rows[rows.length - 1].id;
  }
  return { users, responses };
}
