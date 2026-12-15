import { distanceMeters, formatDistance, type LatLng } from "@/shared/geo";
import { FIELD_LIMITS } from "./limits";

/**
 * Field interview checks (spec §10.3). Pure: each returns a flag or null.
 * `info` flags are recorded but don't flag the response on their own.
 */
export type FieldFlagCode =
  | "NO_GPS"
  | "LOW_GPS_ACCURACY"
  | "OUTSIDE_AREA"
  | "MOVED_DURING_INTERVIEW"
  | "SAME_SPOT_BURST"
  | "CLOCK_WRONG"
  | "PATH_MISMATCH"
  | "AFTER_CLOSE"
  | "LATE_SYNC";

export interface FieldFlag {
  code: FieldFlagCode;
  reason: string;
  info?: boolean;
}

export type FieldSay = (key: FieldFlagCode, params: Record<string, string | number>) => string;

export interface GpsPoint extends LatLng {
  accuracy: number;
}

export function checkNoGps(gpsMode: "OFF" | "OPTIONAL" | "REQUIRED", start: GpsPoint | null, say: FieldSay): FieldFlag | null {
  return gpsMode === "REQUIRED" && !start ? { code: "NO_GPS", reason: say("NO_GPS", {}) } : null;
}

export function checkLowAccuracy(start: GpsPoint | null, say: FieldSay, limitM: number = FIELD_LIMITS.LOW_ACCURACY_M): FieldFlag | null {
  if (!start || start.accuracy <= limitM) return null;
  return { code: "LOW_GPS_ACCURACY", reason: say("LOW_GPS_ACCURACY", { accuracy: Math.round(start.accuracy) }) };
}

export function checkOutsideArea(start: GpsPoint | null, area: { lat: number; lng: number; radiusM: number; name: string } | null, say: FieldSay): FieldFlag | null {
  if (!start || !area) return null;
  const d = distanceMeters(start, area);
  if (d <= area.radiusM) return null;
  return { code: "OUTSIDE_AREA", reason: say("OUTSIDE_AREA", { distance: formatDistance(d - area.radiusM), area: area.name }) };
}

export function checkMoved(start: GpsPoint | null, end: GpsPoint | null, say: FieldSay, limitM: number = FIELD_LIMITS.MOVED_M): FieldFlag | null {
  if (!start || !end) return null;
  const d = distanceMeters(start, end);
  return d > limitM ? { code: "MOVED_DURING_INTERVIEW", reason: say("MOVED_DURING_INTERVIEW", { distance: formatDistance(d) }) } : null;
}

/**
 * `nearby`: start times (ms) of this agent's interviews within SAME_SPOT_M,
 * including this one. Flags when SAME_SPOT_COUNT fall inside one window.
 */
export function checkSameSpotBurst(
  nearby: number[],
  say: FieldSay,
  limits: { count: number; minutes: number } = { count: FIELD_LIMITS.SAME_SPOT_COUNT, minutes: FIELD_LIMITS.SAME_SPOT_WINDOW_MINUTES },
): FieldFlag | null {
  const times = [...nearby].sort((a, b) => a - b);
  const window = limits.minutes * 60_000;
  let best = { count: 0, minutes: 0 };
  for (let i = 0, j = 0; j < times.length; j++) {
    while (times[j] - times[i] > window) i++;
    const count = j - i + 1;
    if (count > best.count) best = { count, minutes: Math.max(1, Math.round((times[j] - times[i]) / 60_000)) };
  }
  return best.count >= limits.count ? { code: "SAME_SPOT_BURST", reason: say("SAME_SPOT_BURST", best) } : null;
}

/** "2 hours", "15 minutes". */
function duration(seconds: number) {
  const m = Math.round(Math.abs(seconds) / 60);
  if (m >= 120) return `${Math.round(m / 60)} hours`;
  if (m >= 60) return "1 hour";
  return `${m} minutes`;
}

export function checkClockWrong(offsetSec: number | null | undefined, say: FieldSay, limitSeconds: number = FIELD_LIMITS.CLOCK_WRONG_SECONDS): FieldFlag | null {
  if (offsetSec == null || Math.abs(offsetSec) <= limitSeconds) return null;
  return { code: "CLOCK_WRONG", reason: say("CLOCK_WRONG", { difference: duration(offsetSec) }) };
}

export function checkPathMismatch(mismatch: boolean, say: FieldSay): FieldFlag | null {
  return mismatch ? { code: "PATH_MISMATCH", reason: say("PATH_MISMATCH", {}) } : null;
}

export function checkAfterClose(startedAt: Date, closedAt: Date | null | undefined, say: FieldSay): FieldFlag | null {
  if (!closedAt || startedAt <= closedAt) return null;
  return { code: "AFTER_CLOSE", reason: say("AFTER_CLOSE", { after: duration((startedAt.getTime() - closedAt.getTime()) / 1000) }) };
}

export function checkLateSync(completedAt: Date | null | undefined, receivedAt: Date, say: FieldSay, limitHours: number = FIELD_LIMITS.LATE_SYNC_HOURS): FieldFlag | null {
  if (!completedAt) return null;
  const hours = (receivedAt.getTime() - completedAt.getTime()) / 3_600_000;
  if (hours <= limitHours) return null;
  const days = Math.round(hours / 24);
  return { code: "LATE_SYNC", reason: say("LATE_SYNC", { after: days >= 2 ? `${days} days` : `${Math.round(hours)} hours` }), info: true };
}

/** Phone time − offset = server time. */
export function correctTime(phoneTime: Date, offsetSec: number) {
  return new Date(phoneTime.getTime() - offsetSec * 1000);
}

/** Equal split with the remainder going to the first agents: 50 / 3 → 17, 17, 16. */
export function splitTarget(total: number, parts: number): number[] {
  const base = Math.floor(total / parts);
  return Array.from({ length: parts }, (_, i) => base + (i < total % parts ? 1 : 0));
}
