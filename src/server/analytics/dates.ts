import type { RelativeRange } from "@/lib/validation/analytics";

/**
 * Date ranges in Somaliland time (Africa/Mogadishu, always UTC+3). Pure,
 * so they can be unit-tested with a fixed `now`. `to` is exclusive.
 */
const OFFSET = 3 * 3_600_000;
const DAY = 86_400_000;

/** Midnight (local) of the local day containing `d`, as a UTC instant. */
export function startOfLocalDay(d: Date) {
  const local = new Date(d.getTime() + OFFSET);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - OFFSET);
}

function startOfLocalMonth(d: Date, monthsBack = 0) {
  const local = new Date(d.getTime() + OFFSET);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - monthsBack, 1) - OFFSET);
}

export interface Range {
  from: Date | null;
  to: Date | null;
}

export function relativeRange(range: RelativeRange | "last90", now = new Date()): Range {
  const today = startOfLocalDay(now);
  switch (range) {
    case "today":
      return { from: today, to: new Date(today.getTime() + DAY) };
    case "last7":
      return { from: new Date(today.getTime() - 6 * DAY), to: new Date(today.getTime() + DAY) };
    case "last30":
      return { from: new Date(today.getTime() - 29 * DAY), to: new Date(today.getTime() + DAY) };
    case "last90":
      return { from: new Date(today.getTime() - 89 * DAY), to: new Date(today.getTime() + DAY) };
    case "thisMonth":
      return { from: startOfLocalMonth(now), to: startOfLocalMonth(now, -1) };
    case "lastMonth":
      return { from: startOfLocalMonth(now, 1), to: startOfLocalMonth(now) };
    case "surveyToDate":
      return { from: null, to: null };
  }
}

/** A custom range: whole local days, `to` included. */
export function customRange(from?: Date | null, to?: Date | null): Range {
  return {
    from: from ? startOfLocalDay(from) : null,
    to: to ? new Date(startOfLocalDay(to).getTime() + DAY) : null,
  };
}

/** The period of the same length just before `r` (for "▲ 12% vs previous 30 days"). */
export function previousPeriod(r: Range): Range | null {
  if (!r.from || !r.to) return null;
  const length = r.to.getTime() - r.from.getTime();
  return { from: new Date(r.from.getTime() - length), to: r.from };
}

/** "2026-11-21" local day of an instant. */
export function localDay(d: Date) {
  return new Date(d.getTime() + OFFSET).toISOString().slice(0, 10);
}

/** "2026-11" local month of an instant. */
export function localMonth(d: Date) {
  return localDay(d).slice(0, 7);
}

export function daysBetween(r: Range) {
  return r.from && r.to ? Math.round((r.to.getTime() - r.from.getTime()) / DAY) : null;
}

/** "2026-11-21 09:30" local (Somaliland) time of an instant. */
export function localStamp(d: Date) {
  return new Date(d.getTime() + OFFSET).toISOString().slice(0, 16).replace("T", " ");
}

/**
 * A Date for an Excel cell that shows the local wall-clock time. Excel dates
 * have no time zone and ExcelJS writes the UTC parts, so shift by +3 h.
 */
export function excelLocalDate(d: Date) {
  return new Date(d.getTime() + OFFSET);
}

/** "2026-11-01 – 2026-11-30": the local days of a range (`to` is exclusive). */
export function rangeDays(r: { from: Date | null; to: Date | null }) {
  return [r.from ? localDay(r.from) : "…", r.to ? localDay(new Date(r.to.getTime() - 1)) : "…"].join(" – ");
}
