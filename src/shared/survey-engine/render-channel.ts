import { channelText } from "./channel-text";
import { stripFormatting } from "./formatting";
import { LIMITS } from "./limits";
import { smsInfo } from "./sms-length";
import { CHOICE_TYPES, SINGLE_PICK_TYPES, type AnswerValue, type Channel, type OptionDef, type QuestionDef, type SurveyDefinition } from "./types";

export interface RenderedQuestion {
  /** What the respondent sees (first page on USSD). */
  text: string;
  /** Characters (SMS: encoding units; USSD: longest page). */
  length: number;
  smsParts?: number;
  smsEncoding?: "GSM7" | "UNICODE";
  /** USSD pages when the menu is split ("0. More" / "9. Back"). */
  pages?: string[];
}

export type ParseResult =
  | { ok: true; value: AnswerValue | null }
  | { ok: true; nav: "more" | "back" }
  | { ok: false; retryMessage: string };

/* ----------------------------- helpers ----------------------------- */

export function findQuestion(def: SurveyDefinition, key: string): QuestionDef {
  const q = def.questions.find((x) => x.key === key);
  if (!q) throw new Error(`Unknown question: ${key}`);
  return q;
}

/** Text in `language`, falling back to the default language. */
export function questionText(def: SurveyDefinition, q: QuestionDef, language: string) {
  const own = q.texts[language];
  const fallback = q.texts[def.defaultLanguage];
  return {
    text: own?.text || fallback?.text || "",
    helpText: own?.helpText || fallback?.helpText || "",
    lowLabel: own?.lowLabel || fallback?.lowLabel || "",
    highLabel: own?.highLabel || fallback?.highLabel || "",
  };
}

export function optionLabel(def: SurveyDefinition, o: OptionDef, language: string) {
  return o.labels[language] || o.labels[def.defaultLanguage] || o.value;
}

/** Labels for the two Yes/No choices. */
export function yesNoLabels(def: SurveyDefinition, q: QuestionDef, language: string) {
  const t = questionText(def, q, language);
  const ct = channelText();
  return { yes: stripFormatting(t.lowLabel || ct.yes), no: stripFormatting(t.highLabel || ct.no) };
}

export function scaleRange(q: QuestionDef): { min: number; max: number } {
  if (q.type === "RATING") return { min: LIMITS.RATING_MIN, max: LIMITS.RATING_MAX };
  if (q.type === "NPS") return { min: LIMITS.NPS_MIN, max: LIMITS.NPS_MAX };
  if (q.type === "LINEAR_SCALE") return { min: q.minValue ?? LIMITS.SCALE_DEFAULT_MIN, max: q.maxValue ?? LIMITS.SCALE_DEFAULT_MAX };
  return { min: q.minValue ?? Number.MIN_SAFE_INTEGER, max: q.maxValue ?? Number.MAX_SAFE_INTEGER };
}

/** Longest text answer for a Short answer / Paragraph question. */
export function textMaxLength(q: QuestionDef) {
  return q.maxLength ?? (q.type === "PARAGRAPH" ? LIMITS.PARAGRAPH_DEFAULT_LENGTH : LIMITS.TEXT_DEFAULT_LENGTH);
}

/** Optional questions of these types can be skipped by replying 0. */
function canSkipWithZero(q: QuestionDef) {
  return !q.isRequired && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "RATING", "YES_NO", "DATE", "TIME"].includes(q.type);
}

function choiceLabels(def: SurveyDefinition, q: QuestionDef, language: string): string[] {
  if (q.type === "YES_NO") {
    const { yes, no } = yesNoLabels(def, q, language);
    return [yes, no];
  }
  return q.options.map((o) => optionLabel(def, o, language));
}

function numbered(labels: string[], offset = 0) {
  return labels.map((label, i) => `${i + 1 + offset}. ${label}`);
}

/* ------------------------------ USSD ------------------------------ */

/** Splits a long choice menu into pages of 8 with "0. More" / "9. Back". */
export function ussdPages(def: SurveyDefinition, q: QuestionDef, language: string): string[] {
  const t = questionText(def, q, language);
  const ct = channelText();
  const perPage = LIMITS.USSD_OPTIONS_PER_PAGE;

  if (CHOICE_TYPES.includes(q.type) || q.type === "YES_NO") {
    const labels = choiceLabels(def, q, language);
    if (labels.length <= perPage) {
      const lines = [t.text, ...numbered(labels)];
      if (canSkipWithZero(q)) lines.push(`0. ${ct.skipHint.replace(/\.$/, "")}`);
      return [lines.join("\n")];
    }
    const pages: string[] = [];
    for (let start = 0; start < labels.length; start += perPage) {
      const slice = labels.slice(start, start + perPage);
      const lines = [t.text, ...numbered(slice)];
      if (start + perPage < labels.length) lines.push(`0. ${ct.more}`);
      if (start > 0) lines.push(`9. ${ct.back}`);
      pages.push(lines.join("\n"));
    }
    return pages;
  }

  const lines = [t.text];
  if (q.type === "RATING" || q.type === "NPS" || q.type === "LINEAR_SCALE") {
    const { min, max } = scaleRange(q);
    if (t.lowLabel) lines.push(`${min} = ${t.lowLabel}`);
    if (t.highLabel) lines.push(`${max} = ${t.highLabel}`);
    lines.push(ct.enterRange(min, max));
  } else if (q.type === "DATE") {
    lines.push(ct.replyDate);
  } else if (q.type === "TIME") {
    lines.push(ct.replyTime);
  } else if (q.type === "NUMBER" && q.minValue != null && q.maxValue != null) {
    lines.push(ct.enterRange(q.minValue, q.maxValue));
  }
  return [lines.join("\n")];
}

/** The follow-up screen after each pick in a USSD multiple-choice question. */
export function renderAddAnother() {
  const ct = channelText();
  return `${ct.addAnother}\n1. ${ct.yes}\n2. ${ct.no}`;
}

/* ------------------------------ render ------------------------------ */

function smsBody(def: SurveyDefinition, q: QuestionDef, language: string): string {
  const t = questionText(def, q, language);
  const ct = channelText();
  const lines = [t.text];

  switch (q.type) {
    case "SINGLE_CHOICE":
    case "DROPDOWN":
    case "YES_NO":
      lines.push(...numbered(choiceLabels(def, q, language)), ct.replyOne);
      break;
    case "MULTIPLE_CHOICE":
      lines.push(...numbered(choiceLabels(def, q, language)), ct.replyMany);
      break;
    case "RATING":
    case "NPS":
    case "LINEAR_SCALE": {
      const { min, max } = scaleRange(q);
      if (t.lowLabel) lines.push(`${min} = ${t.lowLabel}`);
      if (t.highLabel) lines.push(`${max} = ${t.highLabel}`);
      lines.push(ct.replyRange(min, max));
      break;
    }
    case "DATE":
      lines.push(ct.replyDate);
      break;
    case "TIME":
      lines.push(ct.replyTime);
      break;
    case "NUMBER":
      lines.push(q.minValue != null && q.maxValue != null ? ct.replyRange(q.minValue, q.maxValue) : ct.replyNumber);
      break;
    case "TEXT":
    case "PARAGRAPH":
      lines.push(ct.replyText);
      break;
    // File upload and grids can't be sent by text; validation stops them on these channels.
    case "FILE_UPLOAD":
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      break;
  }
  if (canSkipWithZero(q)) lines.push(ct.skipHint);
  return lines.join("\n");
}

function webBody(def: SurveyDefinition, q: QuestionDef, language: string): string {
  const t = questionText(def, q, language);
  const lines = [t.text];
  if (t.helpText) lines.push(t.helpText);
  if (CHOICE_TYPES.includes(q.type) || q.type === "YES_NO") {
    lines.push(...choiceLabels(def, q, language).map((l) => `○ ${l}`));
  }
  return lines.join("\n");
}

function ivrBody(def: SurveyDefinition, q: QuestionDef, language: string): string {
  const t = questionText(def, q, language);
  const labels = choiceLabels(def, q, language);
  if (SINGLE_PICK_TYPES.includes(q.type) || q.type === "YES_NO") {
    return [t.text, ...labels.map((l, i) => `${i + 1}: ${l}`)].join("\n");
  }
  return t.text;
}

/** Exactly what the respondent will see on `channel`. */
export function renderQuestion(
  def: SurveyDefinition,
  key: string,
  language: string,
  channel: Channel,
): RenderedQuestion {
  const q = findQuestion(def, key);
  switch (channel) {
    case "SMS":
    case "WHATSAPP": {
      const text = stripFormatting(smsBody(def, q, language));
      const info = smsInfo(text);
      return {
        text,
        length: info.length,
        smsParts: channel === "SMS" ? info.parts : undefined,
        smsEncoding: channel === "SMS" ? info.encoding : undefined,
      };
    }
    case "USSD": {
      const pages = ussdPages(def, q, language).map(stripFormatting);
      return {
        text: pages[0],
        length: Math.max(...pages.map((p) => [...p].length)),
        pages: pages.length > 1 ? pages : undefined,
      };
    }
    case "IVR": {
      const text = stripFormatting(ivrBody(def, q, language));
      return { text, length: [...text].length };
    }
    default: {
      const text = webBody(def, q, language);
      return { text, length: [...text].length };
    }
  }
}

/* ------------------------------ parse ------------------------------ */

export function retryMessage(def: SurveyDefinition, q: QuestionDef, language: string, tooLongMax?: number) {
  const custom = def.texts[language]?.retry || def.texts[def.defaultLanguage]?.retry;
  const ct = channelText();
  if (tooLongMax) return ct.retryTooLong(tooLongMax);
  if (custom) return custom;
  switch (q.type) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE":
    case "DROPDOWN":
      return ct.retryChoice(q.options.length);
    case "YES_NO":
      return ct.retryChoice(2);
    case "TEXT":
    case "PARAGRAPH":
    case "FILE_UPLOAD":
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      return ct.retryText;
    case "DATE":
      return ct.retryDate;
    case "TIME":
      return ct.retryTime;
    default: {
      const { min, max } = scaleRange(q);
      return q.type === "NUMBER" && (q.minValue == null || q.maxValue == null)
        ? ct.replyNumber
        : ct.retryRange(min, max);
    }
  }
}

const INT = /^-?\d+$/;

/**
 * Turns an SMS/USSD reply into an answer, or returns the retry message.
 * `page` is the 0-based USSD menu page the respondent is looking at.
 */
export function parseReply(
  def: SurveyDefinition,
  key: string,
  channel: Channel,
  rawReply: string,
  options: { language?: string; page?: number } = {},
): ParseResult {
  const q = findQuestion(def, key);
  const language = options.language ?? def.defaultLanguage;
  const raw = rawReply.trim();
  const fail = (tooLongMax?: number): ParseResult => ({
    ok: false,
    retryMessage: retryMessage(def, q, language, tooLongMax),
  });

  const labels = choiceLabels(def, q, language);
  const paged = channel === "USSD" && labels.length > LIMITS.USSD_OPTIONS_PER_PAGE;

  if (raw === "") return q.isRequired ? fail() : { ok: true, value: null };
  if (raw === "0" && canSkipWithZero(q) && !paged) return { ok: true, value: null };

  // USSD paging controls.
  if (paged && CHOICE_TYPES.includes(q.type)) {
    const page = options.page ?? 0;
    const lastPage = Math.ceil(labels.length / LIMITS.USSD_OPTIONS_PER_PAGE) - 1;
    if (raw === "0" && page < lastPage) return { ok: true, nav: "more" };
    if (raw === "9" && page > 0) return { ok: true, nav: "back" };
    if (!INT.test(raw)) return fail();
    const n = Number(raw);
    const index = page * LIMITS.USSD_OPTIONS_PER_PAGE + n - 1;
    const onPage = Math.min(LIMITS.USSD_OPTIONS_PER_PAGE, labels.length - page * LIMITS.USSD_OPTIONS_PER_PAGE);
    if (n < 1 || n > onPage) return fail();
    const keyAt = q.options[index].key;
    return { ok: true, value: q.type === "MULTIPLE_CHOICE" ? [keyAt] : keyAt };
  }

  switch (q.type) {
    case "SINGLE_CHOICE":
    case "DROPDOWN": {
      if (!INT.test(raw)) return fail();
      const n = Number(raw);
      if (n < 1 || n > q.options.length) return fail();
      return { ok: true, value: q.options[n - 1].key };
    }
    case "YES_NO": {
      const { yes, no } = yesNoLabels(def, q, language);
      const word = raw.toLowerCase();
      if (raw === "1" || [yes.toLowerCase(), "yes", "haa"].includes(word)) return { ok: true, value: "yes" };
      if (raw === "2" || [no.toLowerCase(), "no", "maya"].includes(word)) return { ok: true, value: "no" };
      return fail();
    }
    case "MULTIPLE_CHOICE": {
      // USSD picks one per screen; the caller asks "Add another?".
      if (channel === "USSD") {
        if (!INT.test(raw)) return fail();
        const n = Number(raw);
        if (n < 1 || n > q.options.length) return fail();
        return { ok: true, value: [q.options[n - 1].key] };
      }
      const parts = raw.split(/[\s,;]+/).filter(Boolean);
      if (parts.length === 0 || !parts.every((p) => INT.test(p))) return fail();
      const numbers = [...new Set(parts.map(Number))];
      if (numbers.some((n) => n < 1 || n > q.options.length)) return fail();
      const min = q.minSelections ?? 1;
      const max = q.maxSelections ?? q.options.length;
      if (numbers.length < min || numbers.length > max) return fail();
      // Keep the options' own order so "3,1" and "1,3" give the same answer.
      const value = q.options.filter((_, i) => numbers.includes(i + 1)).map((o) => o.key);
      return { ok: true, value };
    }
    case "NUMBER":
    case "RATING":
    case "NPS":
    case "LINEAR_SCALE": {
      if (!INT.test(raw)) return fail();
      const n = Number(raw);
      const { min, max } = scaleRange(q);
      if (n < min || n > max) return fail();
      return { ok: true, value: n };
    }
    case "DATE": {
      const value = parseDateReply(raw);
      return value ? { ok: true, value } : fail();
    }
    case "TIME": {
      const value = parseTimeReply(raw);
      return value ? { ok: true, value } : fail();
    }
    case "FILE_UPLOAD":
    case "CHOICE_GRID":
    case "CHECKBOX_GRID":
      return fail();
    case "TEXT":
    case "PARAGRAPH": {
      const max = Math.min(
        textMaxLength(q),
        channel === "USSD" ? LIMITS.USSD_TEXT_MAX : Number.MAX_SAFE_INTEGER,
      );
      if ([...raw].length > max) return fail(max);
      return { ok: true, value: raw };
    }
  }
}

/* ------------------------------ dates and times ------------------------------ */

/** "YYYY-MM-DD" when the parts make a real calendar date. */
export function isoDate(year: number, month: number, day: number): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  if (year < 1900 || year > 2200) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** SMS/USSD date reply: DD/MM/YYYY (also - or . between parts) or YYYY-MM-DD. */
export function parseDateReply(raw: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  if (dmy) return isoDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  return null;
}

/** Time reply "HH:MM" (also "H.MM" or "HHMM"), 24-hour clock. */
export function parseTimeReply(raw: string): string | null {
  const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(raw);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
