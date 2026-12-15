/**
 * Next run of a report schedule (spec §9.4). Times are in Africa/Mogadishu
 * (UTC+3, no daylight saving) and returned as UTC instants. Pure.
 */
const OFFSET = 3 * 3_600_000;
const DAY = 86_400_000;

export interface ScheduleTiming {
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  dayOfWeek?: number | null; // 1 = Monday … 7 = Sunday
  dayOfMonth?: number | null; // 1–28
  timeOfDay: string; // "08:00"
}

/** The first run strictly after `after`. */
export function nextRunAt(s: ScheduleTiming, after = new Date()): Date {
  const [h, m] = s.timeOfDay.split(":").map(Number);
  const local = new Date(after.getTime() + OFFSET);
  const y = local.getUTCFullYear();
  const mo = local.getUTCMonth();
  const d = local.getUTCDate();
  const at = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day, h, m) - OFFSET);

  if (s.frequency === "MONTHLY") {
    const day = s.dayOfMonth ?? 1;
    let t = at(y, mo, day);
    if (t <= after) t = at(y, mo + 1, day);
    return t;
  }
  let t = at(y, mo, d);
  if (s.frequency === "DAILY") return t > after ? t : new Date(t.getTime() + DAY);
  const want = s.dayOfWeek ?? 1;
  const today = ((local.getUTCDay() + 6) % 7) + 1; // 1 = Monday
  t = new Date(t.getTime() + ((want - today + 7) % 7) * DAY);
  return t > after ? t : new Date(t.getTime() + 7 * DAY);
}
