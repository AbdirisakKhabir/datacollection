/**
 * Formula injection (Phase 7 §6.4): respondents can type "=HYPERLINK(...)"
 * into a text answer. In CSV, any text starting with = + - @ tab or
 * carriage return gets a leading single quote so Excel shows it as text.
 * In XLSX, values are written as plain string cells (never formulas).
 * Every export goes through these helpers.
 */
const DANGEROUS = /^[=+\-@\t\r]/;

export function safeCsvValue<T>(value: T): T | string {
  return typeof value === "string" && DANGEROUS.test(value) ? `'${value}` : value;
}

export function safeCsvRow<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = safeCsvValue(v);
  return out as T;
}

/**
 * XLSX: a string that looks like a formula stays a string. ExcelJS only
 * writes a formula for `{ formula }` objects, so plain strings are already
 * safe; objects with a formula from user data are turned into text.
 */
export function safeXlsxValue(value: unknown): unknown {
  if (value && typeof value === "object" && !(value instanceof Date) && ("formula" in value || "sharedFormula" in value)) {
    return String((value as { result?: unknown; formula?: unknown }).result ?? (value as { formula?: unknown }).formula ?? "");
  }
  return value;
}

export function safeXlsxRow<T extends Record<string, unknown> | unknown[]>(row: T): T {
  if (Array.isArray(row)) return row.map(safeXlsxValue) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k] = safeXlsxValue(v);
  return out as T;
}
