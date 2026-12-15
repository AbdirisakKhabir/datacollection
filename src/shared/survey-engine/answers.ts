import { LIMITS } from "./limits";
import { isoDate, parseTimeReply, scaleRange, textMaxLength } from "./render-channel";
import { gridCell, splitGridCell, type AnswerValue, type QuestionDef } from "./types";

export type AnswerError =
  | "required"
  | "invalid_option"
  | "too_few"
  | "too_many"
  | "out_of_range"
  | "not_a_number"
  | "too_long"
  | "invalid_date"
  | "invalid_time"
  | "row_required";

export type AnswerCheck =
  | { ok: true; value: AnswerValue | null }
  | { ok: false; error: AnswerError; params?: Record<string, number> };

const empty = (v: unknown) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * Checks and normalises a structured answer (web form, field app) for a
 * question. `null` means skipped. SMS/USSD replies go through parseReply.
 */
export function checkAnswer(q: QuestionDef, value: unknown): AnswerCheck {
  if (empty(value)) return q.isRequired ? { ok: false, error: "required" } : { ok: true, value: null };

  switch (q.type) {
    case "SINGLE_CHOICE":
    case "DROPDOWN": {
      if (typeof value !== "string" || !q.options.some((o) => o.key === value)) return { ok: false, error: "invalid_option" };
      return { ok: true, value };
    }
    case "YES_NO": {
      if (value !== "yes" && value !== "no") return { ok: false, error: "invalid_option" };
      return { ok: true, value };
    }
    case "MULTIPLE_CHOICE": {
      if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) return { ok: false, error: "invalid_option" };
      const keys = [...new Set(value as string[])];
      if (!keys.every((k) => q.options.some((o) => o.key === k))) return { ok: false, error: "invalid_option" };
      const min = q.minSelections ?? 1;
      const max = q.maxSelections ?? q.options.length;
      if (keys.length < min) return { ok: false, error: "too_few", params: { min, max } };
      if (keys.length > max) return { ok: false, error: "too_many", params: { min, max } };
      // Keep the options' own order.
      return { ok: true, value: q.options.filter((o) => keys.includes(o.key)).map((o) => o.key) };
    }
    case "NUMBER":
    case "RATING":
    case "NPS":
    case "LINEAR_SCALE": {
      const n = typeof value === "number" ? value : typeof value === "string" && /^-?\d+$/.test(value.trim()) ? Number(value) : NaN;
      if (!Number.isInteger(n)) return { ok: false, error: "not_a_number" };
      const { min, max } = scaleRange(q);
      if (n < min || n > max) return { ok: false, error: "out_of_range", params: { min, max } };
      return { ok: true, value: n };
    }
    case "TEXT":
    case "PARAGRAPH": {
      if (typeof value !== "string") return { ok: false, error: "invalid_option" };
      const text = value.trim();
      if (!text) return q.isRequired ? { ok: false, error: "required" } : { ok: true, value: null };
      const max = textMaxLength(q);
      if ([...text].length > max) return { ok: false, error: "too_long", params: { max } };
      return { ok: true, value: text };
    }
    case "DATE": {
      const m = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim()) : null;
      const date = m ? isoDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
      return date ? { ok: true, value: date } : { ok: false, error: "invalid_date" };
    }
    case "TIME": {
      const time = typeof value === "string" && /^\d{2}:\d{2}$/.test(value.trim()) ? parseTimeReply(value.trim()) : null;
      return time ? { ok: true, value: time } : { ok: false, error: "invalid_time" };
    }
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      return checkGrid(q, value);
    case "FILE_UPLOAD": {
      // File ids from the upload endpoint; the recorder checks they belong to this response.
      if (!Array.isArray(value) || !value.every((v) => typeof v === "string" && /^[\w-]{1,40}$/.test(v))) {
        return { ok: false, error: "invalid_option" };
      }
      const ids = [...new Set(value as string[])];
      const max = Math.min(q.maxSelections ?? 1, LIMITS.MAX_FILES);
      if (ids.length > max) return { ok: false, error: "too_many", params: { min: 1, max } };
      return { ok: true, value: ids };
    }
  }
}

/** Whether an answer picked the question's "Other (please say)" option. */
export function pickedOther(q: QuestionDef, value: AnswerValue | null): boolean {
  const other = q.options.find((o) => o.isOther)?.key;
  if (!other || value === null) return false;
  return Array.isArray(value) ? value.includes(other) : value === other;
}

/** Grid answers are ["row:column", …]; a choice grid has at most one column per row. */
function checkGrid(q: QuestionDef, value: unknown): AnswerCheck {
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) return { ok: false, error: "invalid_option" };
  const rows = q.rows ?? [];
  const cells = new Set<string>();
  for (const cell of value as string[]) {
    const { row, column } = splitGridCell(cell);
    if (!rows.some((r) => r.key === row) || !q.options.some((o) => o.key === column)) return { ok: false, error: "invalid_option" };
    cells.add(gridCell(row, column));
  }
  const perRow = rows.map((r) => q.options.filter((o) => cells.has(gridCell(r.key, o.key))).map((o) => gridCell(r.key, o.key)));
  if (q.type === "CHOICE_GRID" && perRow.some((c) => c.length > 1)) return { ok: false, error: "too_many", params: { min: 1, max: 1 } };
  // Required: every row needs an answer (like Google Forms' "Require a response in each row").
  if (q.isRequired && perRow.some((c) => c.length === 0)) return { ok: false, error: "row_required" };
  const ordered = perRow.flat();
  return { ok: true, value: ordered.length ? ordered : null };
}
