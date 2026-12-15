import { randomBytes } from "node:crypto";
import type { NextRequest } from "next/server";
import { db } from "../db";
import { HttpError } from "../errors";
import { msg } from "../messages";
import { metaFromHeaders } from "../request-context";
import { LoginError, verifyLogin } from "../services/auth";
import { authenticateDevice } from "../services/field-devices";
import { decrypt, encrypt } from "./crypto/keys";

/**
 * The server half of field-phone encryption (Phase 7 §5.3). Each device has
 * a random 256-bit "server device key", stored encrypted with the key ring.
 * The phone gets it only after a successful online login (first login, or
 * the "forgot PIN" recovery) and uses it to wrap its data key; it never
 * keeps it. Blocking the device deletes the key, so a stolen phone's data
 * can't be opened with a new login.
 */

export function newServerWrapKey() {
  const raw = randomBytes(32).toString("base64");
  return { raw, stored: encrypt(raw) };
}

export function readServerWrapKey(stored: string | null): string | null {
  if (!stored) return null;
  try {
    return decrypt(stored);
  } catch {
    return null;
  }
}

/** POST /api/field/unwrap-key: device token + email/password of the device's own user. */
export async function serverWrapKeyFor(req: NextRequest, body: { email: string; password: string }) {
  const { device } = await authenticateDevice(req);
  let login: { id: string };
  try {
    login = await verifyLogin(body, metaFromHeaders(req.headers));
  } catch (e) {
    if (e instanceof LoginError) throw new HttpError(e.code === "rate_limited" ? 429 : 401, msg(`auth.login.errors.${e.code}`), undefined, { code: e.code });
    throw e;
  }
  if (login.id !== device.userId) throw new HttpError(403, msg("api.fieldKeyWrongUser"), undefined, { code: "WRONG_USER" });
  const fresh = await db.fieldDevice.findUnique({ where: { id: device.id }, select: { serverWrapKey: true } });
  const key = readServerWrapKey(fresh?.serverWrapKey ?? null);
  if (!key) throw new HttpError(410, msg("api.fieldKeyGone"), undefined, { code: "NO_KEY" });
  return { wrapKey: key };
}
