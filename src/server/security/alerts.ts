import { createSocket } from "node:dgram";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { logger } from "../logger";
import { msg } from "../messages";
import { getSetting, getSettings } from "../settings";

/**
 * Security alerts (Phase 7 §8.2). High and Critical: e-mail to the security
 * contacts at once and a notification to Super Admins. Medium: the daily
 * summary. Low: Security Center only. The same alert (dedupe key) isn't
 * repeated within an hour. Optionally mirrored to a SIEM as syslog JSON.
 */

export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type Severity = (typeof SEVERITIES)[number];
export const ALERT_STATUSES = ["OPEN", "INVESTIGATING", "RESOLVED", "FALSE_ALARM"] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export const DEDUPE_MS = 60 * 60_000;

export interface AlertInput {
  code: string;
  severity: Severity;
  title: string;
  details: Record<string, unknown>;
  userId?: string | null;
  ipAddress?: string | null;
  /** Same key within an hour = no new alert. Default: code + user + IP. Null = never deduplicated. */
  dedupeKey?: string | null;
}

export async function raiseAlert(input: AlertInput, now = new Date()) {
  try {
    const dedupeKey = input.dedupeKey === undefined ? `${input.code}:${input.userId ?? ""}:${input.ipAddress ?? ""}`.slice(0, 150) : input.dedupeKey;
    if (dedupeKey) {
      const recent = await db.securityAlert.findFirst({ where: { dedupeKey, createdAt: { gt: new Date(now.getTime() - DEDUPE_MS) } }, select: { id: true } });
      if (recent) return null;
    }
    const alert = await db.securityAlert.create({
      data: {
        code: input.code.slice(0, 40),
        severity: input.severity,
        title: input.title.slice(0, 200),
        details: input.details as Prisma.InputJsonValue,
        userId: input.userId ?? null,
        ipAddress: input.ipAddress?.slice(0, 45) ?? null,
        dedupeKey: dedupeKey?.slice(0, 150) ?? null,
        createdAt: now,
      },
    });
    void toSiem({ type: "security_alert", id: alert.id, code: alert.code, severity: alert.severity, title: alert.title, userId: alert.userId, ip: alert.ipAddress, at: now.toISOString() });
    if (input.severity === "HIGH" || input.severity === "CRITICAL") await sendUrgent(alert);
    return alert;
  } catch (err) {
    // An alert must never break the action that caused it.
    logger.error({ err, code: input.code }, "security alert failed");
    return null;
  }
}

async function sendUrgent(alert: { id: string; code: string; severity: string; title: string; createdAt: Date }) {
  const { notify } = await import("../services/notifications");
  await notify({
    type: "security_alert",
    superAdminsOnly: true,
    title: alert.title,
    body: msg("security.alerts.notifyBody", { severity: msg(`security.severity.${alert.severity}`), code: alert.code }),
    link: `/admin/security/alerts?id=${alert.id}`,
    dedupeKey: `alert:${alert.id}`,
  });
  const contacts = await getSetting("security.contacts");
  const { mailConfigured, sendMail } = await import("../services/mailer");
  if (contacts.length && (await mailConfigured())) {
    const base = (process.env.AUTH_URL || "").replace(/\/$/, "");
    try {
      await sendMail({
        to: contacts,
        subject: `[${alert.severity}] ${(await getSetting("org.name"))} Data Collection – ${alert.title}`,
        text: [alert.title, "", `${msg("security.alerts.code")}: ${alert.code}`, `${msg("security.alerts.time")}: ${alert.createdAt.toISOString()}`, "", `${base}/admin/security/alerts?id=${alert.id}`].join("\n"),
      });
    } catch (err) {
      logger.warn({ err }, "security alert email failed");
    }
  }
  await db.securityAlert.update({ where: { id: alert.id }, data: { notifiedAt: new Date() } });
}

/* ------------------------------ SIEM ------------------------------ */

/** Sends one JSON event to SIEM_SYSLOG_URL (udp://host:514, tcp is not used; http(s):// gets a POST). Never throws. */
export async function toSiem(event: Record<string, unknown>) {
  const url = process.env.SIEM_SYSLOG_URL;
  if (!url) return;
  const line = JSON.stringify({ app: "telesom-dct", env: process.env.APP_ENV ?? "development", ...event });
  try {
    const u = new URL(url);
    if (u.protocol === "udp:") {
      const socket = createSocket(u.hostname.includes(":") ? "udp6" : "udp4");
      // RFC 5424 header, then the JSON (facility 10 = security/auth, severity 4 = warning).
      const msgBuf = Buffer.from(`<84>1 ${new Date().toISOString()} - telesom-dct - security - ${line}`);
      await new Promise<void>((resolve) => socket.send(msgBuf, Number(u.port || 514), u.hostname, () => {
        socket.close();
        resolve();
      }));
    } else if (u.protocol === "http:" || u.protocol === "https:") {
      await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: line, signal: AbortSignal.timeout(3000) });
    }
  } catch (err) {
    logger.warn({ err }, "SIEM send failed");
  }
}

/* ------------------------------ reading and handling ------------------------------ */

export async function listAlerts(q: { severity?: string; status?: string; code?: string; dateFrom?: Date; dateTo?: Date; page: number; perPage: number }) {
  const where: Prisma.SecurityAlertWhereInput = {
    ...(q.severity ? { severity: q.severity } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.code ? { code: q.code } : {}),
    ...(q.dateFrom || q.dateTo ? { createdAt: { ...(q.dateFrom ? { gte: q.dateFrom } : {}), ...(q.dateTo ? { lte: q.dateTo } : {}) } } : {}),
  };
  const [total, rows] = await Promise.all([
    db.securityAlert.count({ where }),
    db.securityAlert.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (q.page - 1) * q.perPage, take: q.perPage }),
  ]);
  const ids = [...new Set(rows.flatMap((r) => [r.userId, r.handledById]).filter(Boolean) as string[])];
  const names = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return {
    data: rows.map((r) => ({ ...r, userName: r.userId ? (names.get(r.userId) ?? null) : null, handledBy: r.handledById ? (names.get(r.handledById) ?? null) : null })),
    meta: { page: q.page, perPage: q.perPage, total, lastPage: Math.max(1, Math.ceil(total / q.perPage)) },
  };
}

export async function openAlertCounts() {
  const rows = await db.securityAlert.groupBy({ by: ["severity"], where: { status: { in: ["OPEN", "INVESTIGATING"] } }, _count: { _all: true } });
  const out: Record<Severity, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  for (const r of rows) out[r.severity as Severity] = r._count._all;
  return out;
}

/** Daily summary at 08:00: Medium (and higher) alerts of the last 24 hours, plus the latest log chain hash. */
export async function dailySummary(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3_600_000);
  const alerts = await db.securityAlert.findMany({ where: { createdAt: { gte: since }, severity: { in: ["MEDIUM", "HIGH", "CRITICAL"] } }, orderBy: { createdAt: "asc" } });
  const head = await db.logChainHead.findUnique({ where: { id: 1 } });
  const s = await getSettings(["security.contacts", "org.name"]);
  const lines = [
    msg("security.summary.intro", { count: alerts.length }),
    "",
    ...alerts.map((a) => `- [${a.severity}] ${a.createdAt.toISOString().slice(0, 16).replace("T", " ")} ${a.code}: ${a.title} (${a.status})`),
    "",
    msg("security.summary.chain", { seq: head?.lastSeq ?? 0, hash: head?.hash ?? "—" }),
  ];
  const { mailConfigured, sendMail } = await import("../services/mailer");
  if (s["security.contacts"].length && (await mailConfigured())) {
    await sendMail({ to: s["security.contacts"], subject: `${s["org.name"]} Data Collection – ${msg("security.summary.subject", { date: now.toISOString().slice(0, 10) })}`, text: lines.join("\n") });
  }
  await db.securityAlert.updateMany({ where: { id: { in: alerts.map((a) => a.id) }, notifiedAt: null }, data: { notifiedAt: now } });
  return { alerts: alerts.length, sent: s["security.contacts"].length > 0 };
}
