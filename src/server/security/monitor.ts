import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { logger } from "../logger";
import { msg } from "../messages";
import { getSettings } from "../settings";
import { raiseAlert } from "./alerts";
import * as d from "./detectors";
import { countryOf } from "./geoip";

/**
 * Feeds the detectors (Phase 7 §8.1): event hooks called by the services
 * where things happen, and runPeriodicDetectors() every 5 minutes from
 * /api/cron/security. Nothing here may break the action that triggered it.
 */

async function fire(det: d.Detection | null) {
  if (!det) return null;
  return raiseAlert({ code: det.code, severity: det.severity, title: msg(`security.detections.${det.title.key}`, det.title.values), details: det.details, userId: det.userId ?? null, ipAddress: det.ipAddress ?? null, dedupeKey: det.dedupeKey });
}

async function safely(name: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    logger.error({ err, detector: name }, "security detector failed");
  }
}

export async function recordEvent(kind: string, data: { userId?: string | null; ipAddress?: string | null; subject?: string | null; data?: Record<string, unknown> }, at = new Date()) {
  await db.securityEvent.create({ data: { kind, userId: data.userId ?? null, ipAddress: data.ipAddress?.slice(0, 45) ?? null, subject: data.subject?.slice(0, 190) ?? null, data: (data.data ?? undefined) as Prisma.InputJsonValue | undefined, createdAt: at } }).catch((err) => logger.warn({ err, kind }, "security event not saved"));
}

/* ------------------------------ event hooks ------------------------------ */

export const onAccountLocked = (e: { userId: string; name: string; ip: string | null; failures: number }, at = new Date()) => safely("BRUTE_FORCE_ACCOUNT", () => fire(d.bruteForceAccount({ ...e, at })));

export function onLogin(e: { userId: string; name: string; roleName: string; ip: string | null }, at = new Date()) {
  return safely("login", async () => {
    const s = await getSettings(["security.unusualHourStart", "security.unusualHourEnd", "org.timeZone"]);
    await fire(d.loginUnusualTime({ ...e, at }, { startHour: s["security.unusualHourStart"], endHour: s["security.unusualHourEnd"], timeZone: s["org.timeZone"] }));
    const country = await countryOf(e.ip);
    if (country) {
      const seen = await db.securityEvent.findMany({ where: { kind: "login_country", userId: e.userId }, distinct: ["subject"], select: { subject: true } });
      await fire(d.newCountry({ ...e, country, seen: seen.map((x) => x.subject!).filter(Boolean) }));
      if (!seen.some((x) => x.subject === country)) await recordEvent("login_country", { userId: e.userId, subject: country }, at);
    }
  });
}

export function onExport(actor: Pick<CurrentUser, "id" | "name">, rows: number, at = new Date()) {
  return safely("LARGE_EXPORT", async () => {
    const s = await getSettings(["security.largeExportRows", "security.exportsPerHour"]);
    const exportsLastHour = await db.securityEvent.count({ where: { kind: "export", userId: actor.id, createdAt: { gt: new Date(at.getTime() - 3_600_000) } } });
    await fire(d.largeExport({ userId: actor.id, name: actor.name, rows, exportsLastHour, at }, { rows: s["security.largeExportRows"], perHour: s["security.exportsPerHour"] }));
  });
}

/** After responses are deleted or erased (count = how many this time). */
export function onResponsesDeleted(actor: Pick<CurrentUser, "id" | "name">, count: number, at = new Date()) {
  return safely("MASS_DELETE", async () => {
    await recordEvent("responses_deleted", { userId: actor.id, data: { count } }, at);
    const rows = await db.securityEvent.findMany({ where: { kind: "responses_deleted", userId: actor.id, createdAt: { gt: new Date(at.getTime() - 3_600_000) } }, select: { data: true } });
    const total = rows.reduce((n, r) => n + Number((r.data as { count?: number } | null)?.count ?? 0), 0);
    const { "security.massDeletePerHour": limit } = await getSettings(["security.massDeletePerHour"]);
    await fire(d.massDelete({ userId: actor.id, name: actor.name, deletedLastHour: total, at }, limit));
  });
}

export const onRoleAssigned = (actor: Pick<CurrentUser, "id" | "name">, target: string, roleName: string) =>
  safely("PRIVILEGE_GRANTED", () => fire(d.privilegeGranted({ kind: "role", actorId: actor.id, by: actor.name, target, roleName })));

export const onPermissionsAdded = (actor: Pick<CurrentUser, "id" | "name">, roleName: string, added: string[]) =>
  safely("PRIVILEGE_GRANTED", () => fire(d.privilegeGranted({ kind: "permissions", actorId: actor.id, by: actor.name, target: roleName, roleName, added })));

export const onSettingsChanged = (actor: { id: string; name: string }, group: string, keys: string[], at = new Date()) =>
  safely("SECURITY_SETTING_CHANGED", () => fire(d.securitySettingChanged({ actorId: actor.id, by: actor.name, group, keys, at })));

export const onLogChainChecked = (r: { ok: boolean; firstBrokenSeq: number | null; checked: number }) => safely("LOG_CHAIN_BROKEN", () => fire(d.logChainBroken(r)));

/* ------------------------------ every 5 minutes ------------------------------ */

export async function runPeriodicDetectors(now = new Date()) {
  const s = await getSettings(["security.sprayAccounts", "security.cronBadSecretPerHour", "security.publicStartFactor", "security.botFailuresPerHour"]);
  let alerts = 0;
  const count = async (det: d.Detection | null) => {
    if (await fire(det)) alerts++;
  };

  await safely("BRUTE_FORCE_SPRAY", async () => {
    const failures = await db.securityEvent.findMany({ where: { kind: "login_failed", createdAt: { gt: new Date(now.getTime() - 15 * 60_000) } }, select: { ipAddress: true, subject: true, createdAt: true } });
    for (const det of d.bruteForceSpray(failures.map((f) => ({ ip: f.ipAddress, account: f.subject ?? "", at: f.createdAt })), { accounts: s["security.sprayAccounts"], windowMinutes: 15 }, now)) await count(det);
  });

  await safely("JOB_TAMPERING", async () => {
    const rows = await db.securityEvent.groupBy({ by: ["ipAddress"], where: { kind: "cron_bad_secret", createdAt: { gt: new Date(now.getTime() - 3_600_000) } }, _count: { _all: true } });
    for (const r of rows) await count(d.jobTampering({ ip: r.ipAddress, badCalls: r._count._all, at: now }, s["security.cronBadSecretPerHour"]));
  });

  await safely("FIELD_DEVICE_ABUSE", async () => {
    const since = new Date(now.getTime() - 3_600_000);
    const blocked = await db.securityEvent.groupBy({ by: ["subject"], where: { kind: "device_blocked_call", createdAt: { gt: since } }, _count: { _all: true } });
    for (const b of blocked) {
      const dev = b.subject ? await db.fieldDevice.findUnique({ where: { id: b.subject }, select: { id: true, name: true, userId: true } }) : null;
      if (dev) await count(d.fieldDeviceAbuse({ deviceId: dev.id, deviceName: dev.name, userId: dev.userId, blockedCalls: b._count._all, points: [] }, { blockedCalls: 3, speedKmh: 300, minKm: 50 }));
    }
    const recent = await db.response.findMany({
      where: { receivedAt: { gt: since }, fieldDeviceId: { not: null }, gpsStartLat: { not: null }, deviceStartedAt: { not: null } },
      select: { fieldDeviceId: true, gpsStartLat: true, gpsStartLng: true, deviceStartedAt: true, fieldDevice: { select: { name: true, userId: true } } },
      take: 5000,
    });
    const byDevice = new Map<string, typeof recent>();
    for (const r of recent) (byDevice.get(r.fieldDeviceId!) ?? byDevice.set(r.fieldDeviceId!, []).get(r.fieldDeviceId!)!).push(r);
    for (const [id, rows] of byDevice) {
      if (rows.length < 2) continue;
      await count(
        d.fieldDeviceAbuse(
          { deviceId: id, deviceName: rows[0].fieldDevice?.name ?? id, userId: rows[0].fieldDevice?.userId ?? "", blockedCalls: 0, points: rows.map((r) => ({ lat: Number(r.gpsStartLat), lng: Number(r.gpsStartLng), at: r.deviceStartedAt! })) },
          { blockedCalls: 3, speedKmh: 300, minKm: 50 },
        ),
      );
    }
  });

  await safely("PUBLIC_ABUSE", async () => {
    const hourAgo = new Date(now.getTime() - 3_600_000);
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    const lastHour = await db.response.groupBy({ by: ["surveyId"], where: { channel: "WEB", isTest: false, startedAt: { gt: hourAgo } }, _count: { _all: true } });
    const bots = await db.securityEvent.groupBy({ by: ["subject"], where: { kind: "bot_failed", createdAt: { gt: hourAgo } }, _count: { _all: true } });
    const ids = [...new Set([...lastHour.map((r) => r.surveyId), ...bots.map((b) => b.subject!).filter(Boolean)])];
    for (const surveyId of ids) {
      const survey = await db.survey.findUnique({ where: { id: surveyId }, select: { code: true } });
      if (!survey) continue;
      const week = await db.response.count({ where: { surveyId, channel: "WEB", isTest: false, startedAt: { gt: weekAgo, lte: hourAgo } } });
      await count(
        d.publicAbuse(
          { surveyId, code: survey.code, startsLastHour: lastHour.find((r) => r.surveyId === surveyId)?._count._all ?? 0, normalPerHour: week / (7 * 24 - 1), botFailuresLastHour: bots.find((b) => b.subject === surveyId)?._count._all ?? 0 },
          { factor: s["security.publicStartFactor"], botFailures: s["security.botFailuresPerHour"], minStarts: 50 },
        ),
      );
    }
  });

  return { alerts };
}

/** Security events older than 30 days are not needed by any detector. */
export async function pruneSecurityEvents(now = new Date()) {
  return (await db.securityEvent.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 30 * 86_400_000) }, kind: { not: "login_country" } } })).count;
}
