import { maskPhone, normalizePhone } from "../../../lib/phone";
import { blindIndex, decrypt, encrypt } from "./keys";

/**
 * Phone numbers in the database (Phase 7 §5.2): encrypted value, blind
 * index for search and duplicates, and the last 4 digits for masked lists.
 */
export interface PhoneColumns {
  phoneEnc: string | null;
  phoneHash: string | null;
  phoneLast4: string | null;
}

export const NO_PHONE: PhoneColumns = { phoneEnc: null, phoneHash: null, phoneLast4: null };

/** Same number in any format ("063 4 000 123", "+252634000123") → same hash. */
export function phoneHash(phone: string): string {
  return blindIndex(`phone:${normalizePhone(phone)}`);
}

export function phoneColumns(phone: string | null | undefined): PhoneColumns {
  const p = phone?.trim();
  if (!p) return { ...NO_PHONE };
  const normal = normalizePhone(p);
  return { phoneEnc: encrypt(normal), phoneHash: phoneHash(normal), phoneLast4: normal.replace(/\D/g, "").slice(-4) };
}

/** The readable number (server only). Null when missing or unreadable. */
export function readPhone(row: { phoneEnc?: string | null } | null | undefined): string | null {
  if (!row?.phoneEnc) return null;
  try {
    return decrypt(row.phoneEnc);
  } catch {
    return null;
  }
}

/** "+252 63 ••• 0123" (the same format as before encryption). */
export function maskedPhone(row: { phoneEnc?: string | null; phoneLast4?: string | null } | null | undefined): string | null {
  if (!row?.phoneEnc) return null;
  return maskPhone(readPhone(row)) ?? (row.phoneLast4 ? `••• ${row.phoneLast4}` : "•••");
}

/** Full number for users allowed to see it, masked otherwise. */
export function displayPhone(row: { phoneEnc?: string | null; phoneLast4?: string | null }, full: boolean): string | null {
  return full ? readPhone(row) : maskedPhone(row);
}
