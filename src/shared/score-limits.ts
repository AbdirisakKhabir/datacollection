/**
 * Display settings shared with the browser: NPS / CSAT colour limits
 * (Settings › Scores and reports) and the date format (Settings › General).
 * The server sets them on every dashboard and print render (<SystemPrefs />),
 * so the browser and the PDF show scores and dates the same way. They are
 * the same for every user, so one shared copy is fine.
 */
export interface ScoreLimits {
  npsRedBelow: number;
  npsGreenAbove: number;
  csatRedBelow: number;
  csatGreenAbove: number;
}

export type DateFormat = "medium" | "numeric" | "iso";

export const DEFAULT_SCORE_LIMITS: ScoreLimits = { npsRedBelow: 0, npsGreenAbove: 30, csatRedBelow: 50, csatGreenAbove: 75 };

let current: ScoreLimits = DEFAULT_SCORE_LIMITS;
let dateFormat: DateFormat = "medium";

export function setScoreLimits(limits: ScoreLimits) {
  current = limits;
}

export function scoreLimits(): ScoreLimits {
  return current;
}

export function setDateFormat(f: DateFormat) {
  dateFormat = f;
}

export function currentDateFormat(): DateFormat {
  return dateFormat;
}

/** "21/11/2026 14:05" or "2026-11-21 14:05" in the given time zone; null = use Intl's medium style. */
export function formatDateFixed(date: Date, timeZone: string, withTime = true): string | null {
  if (dateFormat === "medium") return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const d = dateFormat === "iso" ? `${parts.year}-${parts.month}-${parts.day}` : `${parts.day}/${parts.month}/${parts.year}`;
  return withTime ? `${d} ${parts.hour}:${parts.minute}` : d;
}
