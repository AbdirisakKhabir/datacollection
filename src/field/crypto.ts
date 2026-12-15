/**
 * Encrypted interviews on the phone (Phase 7 §5.3).
 *
 * - A random 256-bit data key encrypts each interview's answers, respondent
 *   details and GPS (AES-GCM, WebCrypto). Only what the lists need stays
 *   readable: ids, outcome, sync state and times.
 * - The data key is stored wrapped twice: with a key derived from the PIN
 *   (PBKDF2-SHA-256, 310,000 iterations, random salt) so the app works
 *   offline, and with the server device key that the server hands out only
 *   after an online login, so a forgotten PIN never loses unsent interviews.
 * - Unlocking with the PIN puts a non-extractable copy of the data key in
 *   memory only; locking the app forgets it.
 */
import { getMeta, setMeta, type InterviewLocal } from "./db";

export const KEY_ITERATIONS = 310_000;

export interface Wrapped {
  iv: string;
  data: string;
}
export interface StoredKeys {
  version: 1;
  pin: (Wrapped & { salt: string; iterations: number }) | null;
  server: Wrapped | null;
}

/** Fields that never stay readable on the phone. */
export const SECRET_FIELDS = ["language", "respondent", "consent", "answers", "path", "stopReason", "noGpsReason", "outsideAreaM", "gpsStart", "gpsEnd"] as const;
type SecretField = (typeof SECRET_FIELDS)[number];
export type StoredInterview = Omit<InterviewLocal, SecretField> & Partial<Pick<InterviewLocal, SecretField>> & { enc?: Wrapped };

const b64 = (bytes: ArrayBuffer | Uint8Array) => {
  const u = new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const subtle = () => globalThis.crypto.subtle;

/* ------------------------------ the key in memory ------------------------------ */

const state: { key: CryptoKey | null; pendingRaw: Uint8Array | null } = { key: null, pendingRaw: null };

export const isUnlocked = () => state.key !== null;

/** Locking the app (or signing out) forgets the key. */
export function lockKey() {
  state.key = null;
  if (state.pendingRaw) state.pendingRaw.fill(0);
  state.pendingRaw = null;
}

async function holdKey(raw: Uint8Array) {
  state.key = await subtle().importKey("raw", raw as BufferSource, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/* ------------------------------ wrapping ------------------------------ */

async function aesKey(raw: Uint8Array) {
  return subtle().importKey("raw", raw as BufferSource, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function pinKey(pin: string, salt: Uint8Array, iterations: number) {
  const base = await subtle().importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function seal(key: CryptoKey, data: Uint8Array): Promise<Wrapped> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), data: b64(await subtle().encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, data as BufferSource)) };
}

async function open(key: CryptoKey, w: Wrapped): Promise<Uint8Array> {
  return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv: unb64(w.iv) as BufferSource }, key, unb64(w.data) as BufferSource));
}

export async function wrapWithPin(raw: Uint8Array, pin: string, iterations = KEY_ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { ...(await seal(await pinKey(pin, salt, iterations), raw)), salt: b64(salt), iterations };
}

export async function unwrapWithPin(w: Wrapped & { salt: string; iterations: number }, pin: string) {
  return open(await pinKey(pin, unb64(w.salt), w.iterations), w);
}

export async function wrapWithServerKey(raw: Uint8Array, serverKeyB64: string) {
  return seal(await aesKey(unb64(serverKeyB64)), raw);
}

export async function unwrapWithServerKey(w: Wrapped, serverKeyB64: string) {
  return open(await aesKey(unb64(serverKeyB64)), w);
}

/* ------------------------------ the flows ------------------------------ */

const getKeys = () => getMeta<StoredKeys>("keys");
const saveKeys = (k: StoredKeys) => setMeta("keys", k);

/**
 * After an online login, with the server device key: recover the existing
 * data key (re-login, forgotten PIN) or make a new one (new phone). Kept in
 * memory until the PIN is set.
 */
export async function afterLogin(serverKey: string | null | undefined, previousServerKey?: string | null) {
  if (!serverKey) return;
  const keys = await getKeys();
  let raw: Uint8Array | null = null;
  // A re-login registers the phone again (new server key): the old device's key
  // (from /api/field/unwrap-key) opens the existing copy.
  for (const k of [previousServerKey, serverKey]) {
    if (raw || !k || !keys?.server) continue;
    try {
      raw = await unwrapWithServerKey(keys.server, k);
    } catch {
      raw = null;
    }
  }
  if (!raw && keys?.pin) {
    // Can't open the old copy with this login's key: re-wrap after the next PIN unlock.
    await saveKeys({ ...keys, server: null });
    await setMeta("pendingServerKey", serverKey);
    return;
  }
  raw ??= crypto.getRandomValues(new Uint8Array(32));
  await saveKeys({ version: 1, pin: keys?.pin ?? null, server: await wrapWithServerKey(raw, serverKey) });
  state.pendingRaw = raw;
  await holdKey(raw);
}

/** Setting or resetting the PIN: wraps the data key (in memory after login or unlock) with it. */
export async function setPinKey(pin: string, currentPin?: string) {
  const keys = await getKeys();
  let raw = state.pendingRaw;
  if (!raw && currentPin && keys?.pin) raw = await unwrapWithPin(keys.pin, currentPin);
  if (!raw) {
    if (keys?.pin || keys?.server) throw new Error("NO_KEY");
    raw = crypto.getRandomValues(new Uint8Array(32)); // very old install without keys
  }
  await saveKeys({ version: 1, server: keys?.server ?? null, pin: await wrapWithPin(raw, pin) });
  await holdKey(raw);
  raw.fill(0);
  state.pendingRaw = null;
  await encryptPlainInterviews();
}

/** PIN unlock: the data key goes into memory (non-extractable). False = wrong PIN. */
export async function unlockWithPin(pin: string): Promise<boolean> {
  const keys = await getKeys();
  if (!keys?.pin) {
    // Installed before Phase 7: make a key now and protect it with this PIN.
    await setPinKey(pin);
    return true;
  }
  let raw: Uint8Array;
  try {
    raw = await unwrapWithPin(keys.pin, pin);
  } catch {
    return false;
  }
  const pendingServer = await getMeta<string>("pendingServerKey");
  if (pendingServer) {
    await saveKeys({ ...keys, server: await wrapWithServerKey(raw, pendingServer) });
    await setMeta("pendingServerKey", null);
  }
  await holdKey(raw);
  raw.fill(0);
  await encryptPlainInterviews();
  return true;
}

/** 5 wrong PINs: the PIN copy goes; the server copy still opens the data after an online login. */
export async function forgetPinKey() {
  const keys = await getKeys();
  if (keys) await saveKeys({ ...keys, pin: null });
  lockKey();
}

/* ------------------------------ files ------------------------------ */

/** File upload answers are kept encrypted with the same data key as interviews. */
export async function sealBytes(data: Uint8Array): Promise<Wrapped> {
  if (!state.key) throw new Error("LOCKED");
  return seal(state.key, data);
}

export async function openBytes(w: Wrapped): Promise<Uint8Array> {
  if (!state.key) throw new Error("LOCKED");
  return open(state.key, w);
}

/* ------------------------------ records ------------------------------ */

export async function encryptInterview(i: InterviewLocal): Promise<StoredInterview> {
  if (!state.key) throw new Error("LOCKED");
  const secret: Record<string, unknown> = {};
  const plain: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(i)) {
    if ((SECRET_FIELDS as readonly string[]).includes(k)) secret[k] = v;
    else plain[k] = v;
  }
  delete plain.enc;
  return { ...(plain as StoredInterview), enc: await seal(state.key, new TextEncoder().encode(JSON.stringify(secret))) };
}

export async function decryptInterview(s: StoredInterview | undefined): Promise<InterviewLocal | undefined> {
  if (!s) return undefined;
  if (!s.enc) return s as InterviewLocal; // saved before Phase 7 (encrypted at the next unlock)
  if (!state.key) throw new Error("LOCKED");
  const secret = JSON.parse(new TextDecoder().decode(await open(state.key, s.enc)));
  const { enc: _enc, ...plain } = s;
  void _enc;
  return { ...plain, ...secret } as InterviewLocal;
}

/** Interviews saved before encryption existed are encrypted as soon as a key is available. */
export async function encryptPlainInterviews() {
  if (!state.key) return 0;
  const { fieldDb } = await import("./db");
  const plain = (await fieldDb().interviews.toArray()).filter((i) => !(i as StoredInterview).enc);
  for (const i of plain) await fieldDb().interviews.put((await encryptInterview(i)) as unknown as InterviewLocal);
  return plain.length;
}
