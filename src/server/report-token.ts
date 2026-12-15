import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { LRUCache } from "lru-cache";

/**
 * One-time signed token for the PDF print page (spec §9.2): valid 2
 * minutes, carries the report, the run's filters and the user whose region
 * scope applies. Signed with AUTH_SECRET.
 */
export interface PrintClaims {
  reportId: string;
  userId: string;
  exp: number;
  jti: string;
}

const used = new LRUCache<string, true>({ max: 5000, ttl: 5 * 60_000 });

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return s;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signPrintToken(reportId: string, userId: string, ttlMs = 2 * 60_000) {
  const payload = b64(JSON.stringify({ reportId, userId, exp: Date.now() + ttlMs, jti: randomUUID() } satisfies PrintClaims));
  const sig = b64(createHmac("sha256", secret()).update(payload).digest());
  return `${payload}.${sig}`;
}

/** Valid, unexpired and not used before; null otherwise. Marks it used. */
export function verifyPrintToken(token: string | null | undefined, reportId: string): PrintClaims | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret()).update(payload).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let claims: PrintClaims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
  if (claims.reportId !== reportId || claims.exp < Date.now() || used.has(claims.jti)) return null;
  used.set(claims.jti, true);
  return claims;
}
