import { LIMITS } from "./limits";

/** GSM 03.38 basic character set (each counts as 1). */
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
/** GSM extension characters (each counts as 2: escape + char). */
const GSM_EXTENDED = "^{}\\[~]|€\f";

const BASIC = new Set(GSM_BASIC);
const EXTENDED = new Set(GSM_EXTENDED);

export interface SmsInfo {
  encoding: "GSM7" | "UNICODE";
  /** Length in encoding units (GSM septets or UCS-2 characters). */
  length: number;
  /** Number of SMS messages needed. */
  parts: number;
  /** Characters that forced Unicode, if any. */
  unicodeChars: string[];
}

export function isGsm7(text: string): boolean {
  for (const ch of text) if (!BASIC.has(ch) && !EXTENDED.has(ch)) return false;
  return true;
}

export function smsInfo(text: string): SmsInfo {
  const unicodeChars = [...new Set([...text].filter((ch) => !BASIC.has(ch) && !EXTENDED.has(ch)))];
  if (unicodeChars.length === 0) {
    let length = 0;
    for (const ch of text) length += EXTENDED.has(ch) ? 2 : 1;
    const parts = length <= LIMITS.SMS_GSM_SINGLE ? 1 : Math.ceil(length / LIMITS.SMS_GSM_PART);
    return { encoding: "GSM7", length, parts: Math.max(parts, 1), unicodeChars };
  }
  // UCS-2: characters outside the BMP (e.g. emoji) take two units.
  let length = 0;
  for (const ch of text) length += ch.codePointAt(0)! > 0xffff ? 2 : 1;
  const parts = length <= LIMITS.SMS_UNICODE_SINGLE ? 1 : Math.ceil(length / LIMITS.SMS_UNICODE_PART);
  return { encoding: "UNICODE", length, parts: Math.max(parts, 1), unicodeChars };
}

/** Replaces curly quotes and similar characters with GSM-7 friendly ones. */
export function toGsmFriendly(text: string): string {
  return text
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ");
}
