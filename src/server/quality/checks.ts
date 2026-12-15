import type { QuestionType } from "@/server/survey-engine";
import { QUALITY_LIMITS } from "./limits";

/**
 * Pure data-quality checks (spec §8.1). Each returns a flag or null.
 * Reasons are English sentences built from `messages` so they can be
 * stored as-is and shown in the review queue.
 */
export type FlagCode = "TOO_FAST" | "DUPLICATE_PHONE" | "DUPLICATE_DEVICE" | "SAME_IP_BURST" | "STRAIGHT_LINING" | "GIBBERISH_TEXT";

export interface Flag {
  code: FlagCode;
  reason: string;
}

export type Say = (key: FlagCode, params: Record<string, string | number>) => string;

export const formatNumber = (n: number) => `R-${String(n).padStart(6, "0")}`;

export function checkTooFast(
  durationSeconds: number,
  answeredCount: number,
  minCompletionSeconds: number | null | undefined,
  say: Say,
  secondsPerQuestion: number = QUALITY_LIMITS.SECONDS_PER_QUESTION,
): Flag | null {
  const min = minCompletionSeconds ?? secondsPerQuestion * answeredCount;
  if (min <= 0 || durationSeconds >= min) return null;
  return { code: "TOO_FAST", reason: say("TOO_FAST", { seconds: durationSeconds, min }) };
}

export function checkDuplicatePhone(otherNumber: number | null, say: Say): Flag | null {
  return otherNumber ? { code: "DUPLICATE_PHONE", reason: say("DUPLICATE_PHONE", { number: formatNumber(otherNumber) }) } : null;
}

export function checkDuplicateDevice(otherNumber: number | null, say: Say): Flag | null {
  return otherNumber ? { code: "DUPLICATE_DEVICE", reason: say("DUPLICATE_DEVICE", { number: formatNumber(otherNumber) }) } : null;
}

/** `count` includes this response. */
export function checkSameIpBurst(count: number, say: Say, limit: number = QUALITY_LIMITS.SAME_IP_COUNT): Flag | null {
  return count >= limit
    ? { code: "SAME_IP_BURST", reason: say("SAME_IP_BURST", { count, minutes: QUALITY_LIMITS.SAME_IP_WINDOW_MINUTES }) }
    : null;
}

export interface ScaleAnswer {
  type: QuestionType;
  /** 0-based position of the chosen option or value on its scale. */
  position: number;
}

/** Same position on every rating / NPS / single-choice question. */
export function checkStraightLining(answers: ScaleAnswer[], say: Say, minQuestions: number = QUALITY_LIMITS.STRAIGHT_LINE_MIN_QUESTIONS): Flag | null {
  const scale = answers.filter((a) => a.type === "RATING" || a.type === "NPS" || a.type === "SINGLE_CHOICE");
  if (scale.length < minQuestions) return null;
  const first = scale[0].position;
  if (!scale.every((a) => a.position === first)) return null;
  return { code: "STRAIGHT_LINING", reason: say("STRAIGHT_LINING", { position: first + 1, count: scale.length }) };
}

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890"];
const VOWELS = /[aeiouy]/i;

/** Whether a text answer looks random (repeats, keyboard runs, no vowels). */
export function looksLikeGibberish(text: string): boolean {
  const letters = text.toLowerCase().replace(/[^a-z]/g, "");
  if (letters.length < 4) return false;
  // Mostly one repeated character ("aaaaaa").
  const counts = new Map<string, number>();
  for (const ch of letters) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  if (Math.max(...counts.values()) / letters.length >= 0.7) return true;
  // Keyboard runs ("asdfgh", "qwerty") covering most of a word.
  for (const word of text.toLowerCase().split(/\s+/).filter((w) => w.length >= 5)) {
    const w = word.replace(/[^a-z0-9]/g, "");
    if (w.length >= 5 && KEYBOARD_ROWS.some((row) => row.includes(w.slice(0, 5)) || row.includes(w.slice(-5)))) return true;
  }
  // A long run of letters with no vowel.
  for (const word of letters.match(/[a-z]+/g) ?? []) {
    if (word.length > QUALITY_LIMITS.NO_VOWEL_RUN && !VOWELS.test(word)) return true;
  }
  return !VOWELS.test(letters) && letters.length > QUALITY_LIMITS.NO_VOWEL_RUN;
}

export function checkGibberish(texts: { key: string; text: string }[], say: Say): Flag | null {
  const bad = texts.find((t) => looksLikeGibberish(t.text));
  return bad ? { code: "GIBBERISH_TEXT", reason: say("GIBBERISH_TEXT", { key: bad.key, text: bad.text.slice(0, 40) }) } : null;
}
