/**
 * Suspicious-activity rules (Phase 7 §8.1). Pure functions: they get the
 * facts (and the limits from Settings › Security+) and return a detection
 * or null. monitor.ts collects the facts and raises the alerts.
 */
import type { Severity } from "./alerts";

export interface Detection {
  code: DetectorCode;
  severity: Severity;
  /** Key under security.detections.* in en.json, and its values. */
  title: { key: string; values: Record<string, string | number> };
  details: Record<string, unknown>;
  userId?: string | null;
  ipAddress?: string | null;
  dedupeKey: string;
}

export const DETECTOR_CODES = [
  "BRUTE_FORCE_ACCOUNT",
  "BRUTE_FORCE_SPRAY",
  "LOGIN_UNUSUAL_TIME",
  "NEW_COUNTRY",
  "PRIVILEGE_GRANTED",
  "LARGE_EXPORT",
  "MASS_DELETE",
  "SECURITY_SETTING_CHANGED",
  "FIELD_DEVICE_ABUSE",
  "PUBLIC_ABUSE",
  "LOG_CHAIN_BROKEN",
  "JOB_TAMPERING",
] as const;
export type DetectorCode = (typeof DETECTOR_CODES)[number];

export const ADMIN_ROLE_NAMES = ["Super Admin", "Admin"];
/** Permissions that make a role powerful (PRIVILEGE_GRANTED). */
export const SENSITIVE_PERMISSIONS = /^(users\.|roles\.|security\.)|^settings\.update$/;

const hourKey = (at: Date) => at.toISOString().slice(0, 13);

/** An account was locked by failed logins. */
export function bruteForceAccount(e: { userId: string; name: string; ip: string | null; failures: number; at: Date }): Detection {
  return {
    code: "BRUTE_FORCE_ACCOUNT",
    severity: "MEDIUM",
    title: { key: "bruteForceAccount", values: { name: e.name, count: e.failures } },
    details: { failures: e.failures },
    userId: e.userId,
    ipAddress: e.ip,
    dedupeKey: `BRUTE_FORCE_ACCOUNT:${e.userId}`,
  };
}

/** Failed logins on N+ different accounts from one IP within the window. */
export function bruteForceSpray(failures: { ip: string | null; account: string; at: Date }[], limits: { accounts: number; windowMinutes: number }, now: Date): Detection[] {
  const since = now.getTime() - limits.windowMinutes * 60_000;
  const byIp = new Map<string, Set<string>>();
  for (const f of failures) {
    if (!f.ip || f.at.getTime() < since) continue;
    (byIp.get(f.ip) ?? byIp.set(f.ip, new Set()).get(f.ip)!).add(f.account.toLowerCase());
  }
  return [...byIp.entries()]
    .filter(([, accounts]) => accounts.size >= limits.accounts)
    .map(([ip, accounts]) => ({
      code: "BRUTE_FORCE_SPRAY" as const,
      severity: "HIGH" as const,
      title: { key: "bruteForceSpray", values: { ip, count: accounts.size, minutes: limits.windowMinutes } },
      details: { accounts: accounts.size, windowMinutes: limits.windowMinutes },
      ipAddress: ip,
      dedupeKey: `BRUTE_FORCE_SPRAY:${ip}`,
    }));
}

/** The hour (0–23) in the organisation's time zone. */
export function localHour(at: Date, timeZone: string) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hour12: false }).format(at)) % 24;
}

/** An Admin or Super Admin signs in between start and end (e.g. 23:00–05:00). */
export function loginUnusualTime(e: { userId: string; name: string; roleName: string; ip: string | null; at: Date }, limits: { startHour: number; endHour: number; timeZone: string }): Detection | null {
  if (!ADMIN_ROLE_NAMES.includes(e.roleName)) return null;
  const h = localHour(e.at, limits.timeZone);
  const inWindow = limits.startHour > limits.endHour ? h >= limits.startHour || h < limits.endHour : h >= limits.startHour && h < limits.endHour;
  if (!inWindow) return null;
  return {
    code: "LOGIN_UNUSUAL_TIME",
    severity: "LOW",
    title: { key: "loginUnusualTime", values: { name: e.name, hour: `${String(h).padStart(2, "0")}:00` } },
    details: { hour: h, role: e.roleName },
    userId: e.userId,
    ipAddress: e.ip,
    dedupeKey: `LOGIN_UNUSUAL_TIME:${e.userId}:${e.at.toISOString().slice(0, 10)}`,
  };
}

/** A login from a country not seen for this user (needs a GeoIP database). */
export function newCountry(e: { userId: string; name: string; ip: string | null; country: string | null; seen: string[] }): Detection | null {
  if (!e.country || !e.seen.length || e.seen.includes(e.country)) return null;
  return {
    code: "NEW_COUNTRY",
    severity: "MEDIUM",
    title: { key: "newCountry", values: { name: e.name, country: e.country } },
    details: { country: e.country, seen: e.seen },
    userId: e.userId,
    ipAddress: e.ip,
    dedupeKey: `NEW_COUNTRY:${e.userId}:${e.country}`,
  };
}

/** Someone is given Admin/Super Admin, or a role gets users.*, roles.*, settings.update or security.*. */
export function privilegeGranted(e: { actorId: string; by: string; target: string } & ({ kind: "role"; roleName: string } | { kind: "permissions"; roleName: string; added: string[] })): Detection | null {
  if (e.kind === "role") {
    if (!ADMIN_ROLE_NAMES.includes(e.roleName)) return null;
    return { code: "PRIVILEGE_GRANTED", severity: "HIGH", title: { key: "privilegeRole", values: { by: e.by, target: e.target, role: e.roleName } }, details: { role: e.roleName }, userId: e.actorId, dedupeKey: `PRIVILEGE_GRANTED:role:${e.target}:${e.roleName}` };
  }
  const sensitive = e.added.filter((p) => SENSITIVE_PERMISSIONS.test(p));
  if (!sensitive.length) return null;
  return {
    code: "PRIVILEGE_GRANTED",
    severity: "HIGH",
    title: { key: "privilegePermissions", values: { by: e.by, role: e.roleName, permissions: sensitive.join(", ") } },
    details: { role: e.roleName, permissions: sensitive },
    userId: e.actorId,
    dedupeKey: `PRIVILEGE_GRANTED:perm:${e.roleName}:${sensitive.sort().join(",")}`,
  };
}

/** One export over N rows, or more than M exports by one user in an hour. */
export function largeExport(e: { userId: string; name: string; rows: number; exportsLastHour: number; at: Date }, limits: { rows: number; perHour: number }): Detection | null {
  const big = e.rows > limits.rows;
  const many = e.exportsLastHour > limits.perHour;
  if (!big && !many) return null;
  return {
    code: "LARGE_EXPORT",
    severity: "MEDIUM",
    title: big ? { key: "largeExportRows", values: { name: e.name, rows: e.rows } } : { key: "largeExportMany", values: { name: e.name, count: e.exportsLastHour } },
    details: { rows: e.rows, exportsLastHour: e.exportsLastHour },
    userId: e.userId,
    dedupeKey: `LARGE_EXPORT:${e.userId}:${hourKey(e.at)}`,
  };
}

/** More than N responses deleted or erased by one user within an hour. */
export function massDelete(e: { userId: string; name: string; deletedLastHour: number; at: Date }, limit: number): Detection | null {
  if (e.deletedLastHour <= limit) return null;
  return { code: "MASS_DELETE", severity: "HIGH", title: { key: "massDelete", values: { name: e.name, count: e.deletedLastHour } }, details: { deletedLastHour: e.deletedLastHour }, userId: e.userId, dedupeKey: `MASS_DELETE:${e.userId}:${hourKey(e.at)}` };
}

export const WATCHED_SETTING_GROUPS = ["security", "securityPlus", "retention", "email"];

/** Any change in the Security, Security+, Retention or Email settings. */
export function securitySettingChanged(e: { actorId: string; by: string; group: string; keys: string[]; at: Date }): Detection | null {
  if (!WATCHED_SETTING_GROUPS.includes(e.group) || !e.keys.length) return null;
  return { code: "SECURITY_SETTING_CHANGED", severity: "MEDIUM", title: { key: "settingChanged", values: { by: e.by, group: e.group, keys: e.keys.join(", ") } }, details: { group: e.group, keys: e.keys }, userId: e.actorId, dedupeKey: `SECURITY_SETTING_CHANGED:${e.group}:${e.at.toISOString()}` };
}

/** Great-circle distance in km. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * A blocked device keeps calling (3+ times in the window), or one device
 * token is used from two places further apart than anyone can travel
 * (over 300 km/h between two points within minutes).
 */
export function fieldDeviceAbuse(e: { deviceId: string; deviceName: string; userId: string; blockedCalls: number; points: { lat: number; lng: number; at: Date }[] }, limits: { blockedCalls: number; speedKmh: number; minKm: number }): Detection | null {
  if (e.blockedCalls >= limits.blockedCalls) {
    return { code: "FIELD_DEVICE_ABUSE", severity: "HIGH", title: { key: "deviceBlockedCalls", values: { device: e.deviceName, count: e.blockedCalls } }, details: { blockedCalls: e.blockedCalls }, userId: e.userId, dedupeKey: `FIELD_DEVICE_ABUSE:blocked:${e.deviceId}` };
  }
  const pts = [...e.points].sort((a, b) => a.at.getTime() - b.at.getTime());
  for (let i = 1; i < pts.length; i++) {
    const km = distanceKm(pts[i - 1], pts[i]);
    const hours = Math.max((pts[i].at.getTime() - pts[i - 1].at.getTime()) / 3_600_000, 1 / 60);
    if (km >= limits.minKm && km / hours > limits.speedKmh) {
      return { code: "FIELD_DEVICE_ABUSE", severity: "HIGH", title: { key: "deviceTwoPlaces", values: { device: e.deviceName, km: Math.round(km) } }, details: { km: Math.round(km), minutes: Math.round(hours * 60) }, userId: e.userId, dedupeKey: `FIELD_DEVICE_ABUSE:places:${e.deviceId}` };
    }
  }
  return null;
}

/** A public survey gets N× its normal start rate, or many bot-check failures in an hour. */
export function publicAbuse(e: { surveyId: string; code: string; startsLastHour: number; normalPerHour: number; botFailuresLastHour: number }, limits: { factor: number; botFailures: number; minStarts: number }): Detection | null {
  const flood = e.startsLastHour >= limits.minStarts && e.startsLastHour > limits.factor * Math.max(e.normalPerHour, 1);
  const bots = e.botFailuresLastHour >= limits.botFailures;
  if (!flood && !bots) return null;
  return {
    code: "PUBLIC_ABUSE",
    severity: "MEDIUM",
    title: flood ? { key: "publicFlood", values: { code: e.code, count: e.startsLastHour, normal: Math.round(e.normalPerHour) } } : { key: "publicBots", values: { code: e.code, count: e.botFailuresLastHour } },
    details: { startsLastHour: e.startsLastHour, normalPerHour: e.normalPerHour, botFailuresLastHour: e.botFailuresLastHour },
    dedupeKey: `PUBLIC_ABUSE:${e.surveyId}`,
  };
}

/** The activity log chain check failed. */
export function logChainBroken(e: { ok: boolean; firstBrokenSeq: number | null; checked: number }): Detection | null {
  if (e.ok) return null;
  return { code: "LOG_CHAIN_BROKEN", severity: "CRITICAL", title: { key: "logChainBroken", values: { seq: e.firstBrokenSeq ?? 0 } }, details: { firstBrokenSeq: e.firstBrokenSeq, checked: e.checked }, dedupeKey: `LOG_CHAIN_BROKEN:${e.firstBrokenSeq}` };
}

/** Repeated calls to /api/cron/* with a wrong secret. */
export function jobTampering(e: { ip: string | null; badCalls: number; at: Date }, limit: number): Detection | null {
  if (e.badCalls < limit) return null;
  return { code: "JOB_TAMPERING", severity: "HIGH", title: { key: "jobTampering", values: { ip: e.ip ?? "?", count: e.badCalls } }, details: { badCalls: e.badCalls }, ipAddress: e.ip, dedupeKey: `JOB_TAMPERING:${e.ip ?? ""}:${hourKey(e.at)}` };
}
