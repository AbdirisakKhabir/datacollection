import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

/**
 * Encryption key ring (Phase 7 §5.1).
 *
 * ENCRYPTION_KEYS="k2:<base64>,k1:<base64>": the first key encrypts new data,
 * the others only decrypt older data. Every value starts with its key id
 * ("k2:..."), so rotating keys never breaks reads. SETTINGS_ENCRYPTION_KEY
 * (Phase 6) is key k1 when ENCRYPTION_KEYS isn't set. Values written by
 * Phase 6 ("enc:v1:...") are read with k1.
 *
 * Staging and production (APP_ENV) refuse to start without keys; a
 * development install derives k1 from AUTH_SECRET so it works out of the box.
 */

export interface KeyRing {
  current: string;
  keys: Map<string, Buffer>;
}

const LEGACY_PREFIX = "enc:v1:";
const VALUE = /^(k\d{1,4}):([A-Za-z0-9_-]+)$/;

const realServer = () => process.env.APP_ENV === "production" || process.env.APP_ENV === "staging";

function decodeKey(id: string, raw: string): Buffer {
  const k = Buffer.from(raw.trim(), "base64");
  if (k.length !== 32) throw new Error(`Encryption key ${id} must be 32 bytes, base64 encoded.`);
  return k;
}

/** Parses "k2:<b64>,k1:<b64>". Exported for tests and the rotation script. */
export function parseKeyRing(raw: string): KeyRing {
  const keys = new Map<string, Buffer>();
  let current = "";
  for (const part of raw.split(",").map((p) => p.trim()).filter(Boolean)) {
    const i = part.indexOf(":");
    const id = part.slice(0, i);
    if (i < 0 || !/^k\d{1,4}$/.test(id)) throw new Error(`Bad key id in ENCRYPTION_KEYS: "${id}" (use k1, k2, ...).`);
    if (keys.has(id)) throw new Error(`Key ${id} appears twice in ENCRYPTION_KEYS.`);
    keys.set(id, decodeKey(id, part.slice(i + 1)));
    current ||= id;
  }
  if (!current) throw new Error("ENCRYPTION_KEYS is empty.");
  return { current, keys };
}

function devKey(purpose: string) {
  return createHash("sha256").update(`${purpose}:${process.env.AUTH_SECRET ?? "dev"}`).digest();
}

let cached: { env: string; ring: KeyRing } | null = null;

export function keyRing(): KeyRing {
  const env = `${process.env.ENCRYPTION_KEYS ?? ""}|${process.env.SETTINGS_ENCRYPTION_KEY ?? ""}|${process.env.AUTH_SECRET ?? ""}`;
  if (cached?.env === env) return cached.ring;
  let ring: KeyRing;
  if (process.env.ENCRYPTION_KEYS) ring = parseKeyRing(process.env.ENCRYPTION_KEYS);
  else if (process.env.SETTINGS_ENCRYPTION_KEY) ring = { current: "k1", keys: new Map([["k1", decodeKey("SETTINGS_ENCRYPTION_KEY", process.env.SETTINGS_ENCRYPTION_KEY)]]) };
  else {
    if (realServer()) throw new Error("ENCRYPTION_KEYS (or SETTINGS_ENCRYPTION_KEY) is required on staging and production.");
    ring = { current: "k1", keys: new Map([["k1", devKey("dct-settings")]]) };
  }
  cached = { env, ring };
  return ring;
}

/** Throws at start-up on a real server without keys (called from instrumentation). */
export function assertKeysConfigured() {
  keyRing();
  blindIndexKey();
}

export function isEncrypted(value: unknown): value is string {
  return typeof value === "string" && (value.startsWith(LEGACY_PREFIX) || VALUE.test(value));
}

/** Key id of an encrypted value ("k1" for Phase 6 values). */
export function keyIdOf(value: string): string | null {
  if (value.startsWith(LEGACY_PREFIX)) return "k1";
  return VALUE.exec(value)?.[1] ?? null;
}

/** AES-256-GCM with the current key: "k2:" + base64url(iv | tag | data). */
export function encrypt(plain: string, ring = keyRing()): string {
  const key = ring.keys.get(ring.current)!;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${ring.current}:${Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url")}`;
}

export function decrypt(value: string, ring = keyRing()): string {
  if (value.startsWith(LEGACY_PREFIX)) {
    const [iv, tag, data] = value.slice(LEGACY_PREFIX.length).split(":");
    const key = ring.keys.get("k1");
    if (!key) throw new Error("Key k1 is needed to read this value.");
    return open(key, Buffer.from(iv, "base64url"), Buffer.from(tag, "base64url"), Buffer.from(data, "base64url"));
  }
  const m = VALUE.exec(value);
  if (!m) throw new Error("Not an encrypted value.");
  const key = ring.keys.get(m[1]);
  if (!key) throw new Error(`Key ${m[1]} is not in ENCRYPTION_KEYS.`);
  const raw = Buffer.from(m[2], "base64url");
  if (raw.length < 28) throw new Error("Encrypted value is too short.");
  return open(key, raw.subarray(0, 12), raw.subarray(12, 28), raw.subarray(28));
}

function open(key: Buffer, iv: Buffer, tag: Buffer, data: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString("utf8");
}

/** Encrypts buffers (report and export files): "DCTE" | key id length | key id | iv | tag | data. */
export function encryptBuffer(plain: Buffer, ring = keyRing()): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ring.keys.get(ring.current)!, iv);
  const data = Buffer.concat([cipher.update(plain), cipher.final()]);
  const id = Buffer.from(ring.current);
  return Buffer.concat([Buffer.from("DCTE"), Buffer.from([id.length]), id, iv, cipher.getAuthTag(), data]);
}

export function isEncryptedBuffer(buf: Buffer) {
  return buf.length > 33 && buf.subarray(0, 4).toString() === "DCTE";
}

/** Reads an encrypted buffer; plain buffers (files saved before Phase 7) are returned as they are. */
export function decryptBuffer(buf: Buffer, ring = keyRing()): Buffer {
  if (!isEncryptedBuffer(buf)) return buf;
  const n = buf[4];
  const id = buf.subarray(5, 5 + n).toString();
  const key = ring.keys.get(id);
  if (!key) throw new Error(`Key ${id} is not in ENCRYPTION_KEYS.`);
  const at = 5 + n;
  const d = createDecipheriv("aes-256-gcm", key, buf.subarray(at, at + 12));
  d.setAuthTag(buf.subarray(at + 12, at + 28));
  return Buffer.concat([d.update(buf.subarray(at + 28)), d.final()]);
}

/* ------------------------------ blind index ------------------------------ */

/** BLIND_INDEX_KEY: HMAC key for searchable hashes. Not rotated with the key ring. */
export function blindIndexKey(): Buffer {
  const raw = process.env.BLIND_INDEX_KEY;
  if (raw) {
    const k = Buffer.from(raw, "base64");
    if (k.length < 32) throw new Error("BLIND_INDEX_KEY must be at least 32 bytes, base64 encoded.");
    return k;
  }
  if (realServer()) throw new Error("BLIND_INDEX_KEY is required on staging and production.");
  return devKey("dct-blind-index");
}

export function blindIndex(value: string, key = blindIndexKey()): string {
  return createHmac("sha256", key).update(value).digest("hex");
}
