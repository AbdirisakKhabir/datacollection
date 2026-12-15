import type { Prisma } from "@/generated/prisma/client";
import * as monitor from "../security/monitor";
import { requireStepUp } from "../security/step-up";
import { db } from "../db";
import { maskPhone, normalizePhone } from "@/lib/phone";
import { NO_PHONE, phoneHash, readPhone } from "../security/crypto/field-crypto";
import type { CurrentUser } from "../authorize";
import { invalidateSurvey } from "../analytics/cache";
import { ValidationError } from "../errors";
import { msg } from "../messages";
import { formatNumber } from "../quality/checks";
import { getSettings } from "../settings";
import { logActivity } from "./activity-log";
import { adjustCounts, isCounted } from "./quotas";
import { surveyScopeWhere } from "./surveys";

/**
 * Respondent privacy (spec §7.2): retention rules shared by the nightly
 * clean-up and the "this will remove …" warning in Settings.
 */

const monthsAgo = (months: number, now = new Date()) => {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d;
};

/**
 * Responses whose phone number the clean-up removes: surveys closed (or
 * archived) longer than `months` ago. A survey's close time is its end date
 * when it has one, otherwise the last change to it (when it was closed).
 */
export function phoneCleanupWhere(months: number, now = new Date()): Prisma.ResponseWhereInput {
  const cutoff = monthsAgo(months, now);
  return {
    phoneEnc: { not: null },
    survey: {
      status: { in: ["CLOSED", "ARCHIVED"] },
      OR: [{ endAt: { lt: cutoff } }, { endAt: null, updatedAt: { lt: cutoff } }],
    },
  };
}

/** Abandoned partial responses older than `months` (by last activity). */
export function partialCleanupWhere(months: number, now = new Date()): Prisma.ResponseWhereInput {
  return { status: "ABANDONED", deletedAt: null, lastActivityAt: { lt: monthsAgo(months, now) } };
}

/** What a retention setting would remove at the next clean-up (0 months = never). */
export async function retentionImpact(phoneMonths: number, partialMonths: number) {
  const [phones, partials] = await Promise.all([
    phoneMonths > 0 ? db.response.count({ where: phoneCleanupWhere(phoneMonths) }) : 0,
    partialMonths > 0 ? db.response.count({ where: partialCleanupWhere(partialMonths) }) : 0,
  ]);
  return { phones, partials };
}

export { monthsAgo };

/* ------------------------------ find and erase (on request) ------------------------------ */


const SYSTEM = { id: null, name: "System" };

/** Every response with this phone number, across all surveys in the user's scope. */
export async function findByPhone(actor: CurrentUser, raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7) throw new ValidationError({ phone: [msg("api.privacyPhoneShort")] });
  const phone = normalizePhone(raw);
  const rows = await db.response.findMany({
    where: { phoneHash: phoneHash(phone), survey: surveyScopeWhere(actor) },
    select: { id: true, number: true, status: true, channel: true, startedAt: true, deletedAt: true, erasedAt: true, survey: { select: { code: true, title: true } } },
    orderBy: { startedAt: "desc" },
    take: 500,
  });
  // Answers per response for these rows only (a Prisma _count would count every answer in the database).
  const answered = rows.length
    ? await db.answer.groupBy({ by: ["responseId"], where: { responseId: { in: rows.map((r) => r.id) } }, _count: { _all: true } })
    : [];
  const answers = new Map(answered.map((a) => [a.responseId, a._count._all]));
  return {
    phone: maskPhone(phone),
    responses: rows.map((r) => ({ id: r.id, ref: formatNumber(r.number), survey: r.survey, status: r.status, channel: r.channel, startedAt: r.startedAt, answers: answers.get(r.id) ?? 0, deleted: Boolean(r.deletedAt) })),
  };
}

/**
 * Removes the phone number, answers, device and location data of the given
 * responses. The rows stay as "Deleted on request" (deleted + erasedAt) so
 * counts and history are explained; counts go down in the same transaction.
 */
export async function eraseResponses(actor: CurrentUser, ids: string[], reason: string) {
  await requireStepUp(actor, "privacy.erase");
  const rows = await db.response.findMany({
    where: { id: { in: ids }, erasedAt: null, survey: surveyScopeWhere(actor) },
    select: { id: true, surveyId: true, regionId: true, shareLinkId: true, assignmentId: true, status: true, isTest: true, qualityStatus: true, deletedAt: true, phoneEnc: true },
  });
  if (!rows.length) throw new ValidationError({ responseIds: [msg("api.privacyNothing")] });
  const phone = readPhone(rows.find((r) => r.phoneEnc));
  const now = new Date();
  // Uploaded files go too (bytes first; the rows are deleted in the transaction).
  const { deleteFilesOfResponses } = await import("./response-files");
  await deleteFilesOfResponses({ id: { in: rows.map((r) => r.id) } });
  await db.$transaction(async (tx) => {
    for (const r of rows) {
      if (isCounted(r)) await adjustCounts(tx, r, -1);
      await tx.responseFile.deleteMany({ where: { responseId: r.id } });
      await tx.answer.deleteMany({ where: { responseId: r.id } });
      await tx.qualityFlag.deleteMany({ where: { responseId: r.id } });
      await tx.response.update({
        where: { id: r.id },
        data: {
          ...NO_PHONE,
          deviceId: null,
          ipHash: null,
          resumeToken: null,
          customerType: null,
          gpsStartLat: null,
          gpsStartLng: null,
          gpsStartAccuracyM: null,
          gpsEndLat: null,
          gpsEndLng: null,
          gpsEndAccuracyM: null,
          notes: null,
          erasedAt: now,
          deletedAt: r.deletedAt ?? now,
        },
      });
    }
    await logActivity(
      {
        action: "data_erased",
        module: "privacy",
        subject: null,
        description: msg("activity.privacy.data_erased", { count: rows.length, phone: maskPhone(phone) ?? "—" }),
        changes: { responses: { old: null, new: rows.length }, reason: { old: null, new: reason.slice(0, 200) } },
      },
      { tx, actor },
    );
  });
  for (const s of new Set(rows.map((r) => r.surveyId))) invalidateSurvey(s);
  await monitor.onResponsesDeleted(actor, rows.length);
  return { erased: rows.length };
}

/* ------------------------------ nightly clean-up ------------------------------ */

/**
 * Retention (Settings › Data retention): phone numbers of closed surveys,
 * abandoned partial responses, old notifications and cron runs, expired
 * report files. One activity log entry with the numbers.
 */
export async function runCleanup(now = new Date()) {
  const s = await getSettings(["retention.phoneMonths", "retention.partialMonths", "retention.notificationDays"]);
  const phones = s["retention.phoneMonths"] > 0 ? (await db.response.updateMany({ where: phoneCleanupWhere(s["retention.phoneMonths"], now), data: NO_PHONE })).count : 0;
  // Abandoned partial responses never count, so no counts change.
  const { deleteFilesOfResponses, purgeOrphanFiles } = await import("./response-files");
  if (s["retention.partialMonths"] > 0) await deleteFilesOfResponses(partialCleanupWhere(s["retention.partialMonths"], now));
  const partials = s["retention.partialMonths"] > 0 ? (await db.response.deleteMany({ where: partialCleanupWhere(s["retention.partialMonths"], now) })).count : 0;
  // Uploads nobody's answer points at (replaced on the web form, or a field interview that never came).
  const uploads = (await purgeOrphanFiles(now)).removed;
  const notifications = (await db.notification.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - s["retention.notificationDays"] * 86_400_000) } } })).count;
  const cronRuns = (await db.cronRun.deleteMany({ where: { startedAt: { lt: new Date(now.getTime() - 30 * 86_400_000) } } })).count;
  const { deleteExpiredFiles } = await import("./report-schedules");
  const files = await deleteExpiredFiles(now);
  if (phones || partials) {
    await logActivity(
      {
        action: "cleanup",
        module: "privacy",
        subject: null,
        description: msg("activity.privacy.cleanup", { phones: phones.toLocaleString("en"), partials: partials.toLocaleString("en") }),
        changes: { phones: { old: null, new: phones }, partials: { old: null, new: partials } },
      },
      { actor: SYSTEM, meta: { ip: null, userAgent: null } },
    );
  }
  return { phones, partials, notifications, cronRuns, files, uploads };
}
