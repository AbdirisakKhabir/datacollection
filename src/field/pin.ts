/**
 * The PIN opens the app offline (spec §9). Stored only as a PBKDF2 hash
 * (WebCrypto, 100,000 iterations, random salt); never sent anywhere.
 */
export const PIN_ITERATIONS = 100_000;
export const MAX_PIN_FAILURES = 5;

export interface PinHash {
  hash: string;
  salt: string;
  iterations: number;
}

const b64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const validPin = (pin: string) => /^\d{4,6}$/.test(pin);

async function derive(pin: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256);
}

export async function hashPin(pin: string, iterations = PIN_ITERATIONS): Promise<PinHash> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: b64(await derive(pin, salt, iterations)), salt: b64(salt), iterations };
}

export async function checkPin(pin: string, stored: PinHash): Promise<boolean> {
  const got = new Uint8Array(await derive(pin, unb64(stored.salt), stored.iterations));
  const want = unb64(stored.hash);
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}
