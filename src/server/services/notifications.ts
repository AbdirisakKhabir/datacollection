import type { Prisma } from "@/generated/prisma/client";
import { ALWAYS_ON, EMAIL_BY_DEFAULT, NOTIFICATION_TYPES, type NotificationType } from "@/lib/notifications";
import type { Permission } from "../access";
import { db } from "../db";
import { msg } from "../messages";
import { logger } from "../logger";
import { getSetting } from "../settings";
import { mailConfigured, sendMail } from "./mailer";

/**
 * In-app and email notifications (spec Phase 6 §6). One function, notify(),
 * used by the services where things happen and by the hourly cron. The
 * same type + dedupeKey reaches a user at most once. Recipients are limited
 * to users with the permission and, when regionIds are given, the region.
 */

export interface NotifyInput {
  type: NotificationType;
  /** Explicit recipients… */
  userIds?: string[];
  /** …or everyone with this permission (and, if given, one of these regions). */
  permission?: Permission;
  regionIds?: string[] | null;
  /** Only Super Admins (system_job_failed). */
  superAdminsOnly?: boolean;
  title: string;
  body?: string;
  link?: string;
  dedupeKey?: string;
}

/** Active users with a permission (Super Admin = all), within the regions if given. */
export async function usersWith(permission: Permission | null, regionIds?: string[] | null, superAdminsOnly = false) {
  const where: Prisma.UserWhereInput = {
    deletedAt: null,
    status: "ACTIVE",
    role: superAdminsOnly ? { isLocked: true } : permission ? { OR: [{ isLocked: true }, { permissions: { some: { permission: { name: permission } } } }] } : undefined,
    ...(regionIds?.length ? { OR: [{ regionScope: "ALL" }, { regions: { some: { regionId: { in: regionIds } } } }] } : {}),
  };
  return db.user.findMany({ where, select: { id: true, name: true, email: true } });
}

async function preferences(userIds: string[], type: NotificationType) {
  const rows = await db.notificationPreference.findMany({ where: { userId: { in: userIds }, type } });
  const byUser = new Map(rows.map((r) => [r.userId, r]));
  return (userId: string) => {
    if (ALWAYS_ON.includes(type)) return { inApp: true, email: byUser.get(userId)?.email ?? EMAIL_BY_DEFAULT.includes(type) };
    const p = byUser.get(userId);
    return { inApp: p?.inApp ?? true, email: p?.email ?? EMAIL_BY_DEFAULT.includes(type) };
  };
}

/** Creates the notifications and sends the emails. Returns how many users were notified. */
export async function notify(input: NotifyInput): Promise<number> {
  try {
    const recipients = input.userIds
      ? await db.user.findMany({ where: { id: { in: input.userIds }, deletedAt: null, status: { not: "INACTIVE" } }, select: { id: true, name: true, email: true } })
      : await usersWith(input.permission ?? null, input.regionIds, input.superAdminsOnly);
    if (!recipients.length) return 0;
    const pref = await preferences(recipients.map((u) => u.id), input.type);
    let count = 0;
    const one = async (u: (typeof recipients)[number]) => {
      const p = pref(u.id);
      if (!p.inApp && !p.email) return;
      let created;
      try {
        created = await db.notification.create({
          data: {
            userId: u.id,
            type: input.type,
            title: input.title.slice(0, 150),
            body: input.body?.slice(0, 500) ?? null,
            link: input.link?.slice(0, 255) ?? null,
            dedupeKey: input.dedupeKey?.slice(0, 150) ?? null,
            // In-app switched off: kept (for de-duplication) but already read and hidden.
            readAt: p.inApp ? null : new Date(),
          },
        });
      } catch (e) {
        if ((e as { code?: string }).code === "P2002") return; // already sent (dedupeKey)
        throw e;
      }
      count++;
      if (p.email) void emailOne(created.id, u.email, input).catch((err) => logger.warn({ err, type: input.type }, "notification email failed"));
    };
    // Recipients in small parallel batches (many admins shouldn't make the caller wait long).
    for (let i = 0; i < recipients.length; i += 25) await Promise.all(recipients.slice(i, i + 25).map(one));
    return count;
  } catch (err) {
    // A notification must never break the action that caused it.
    logger.error({ err, type: input.type }, "notify failed");
    return 0;
  }
}

async function emailOne(id: string, to: string, n: NotifyInput) {
  if (!(await mailConfigured())) return;
  const base = (process.env.AUTH_URL || "").replace(/\/$/, "");
  const org = await getSetting("org.name");
  const url = n.link ? `${base}${n.link}` : base;
  await sendMail({
    to: [to],
    subject: `${org} Data Collection – ${n.title}`,
    text: [n.title, "", n.body ?? "", "", msg("notifications.email.open", { url }), "", msg("notifications.email.footer")].join("\n"),
    html: emailHtml(org, n.title, n.body ?? "", url),
  });
  await db.notification.update({ where: { id }, data: { emailedAt: new Date() } });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Simple email with the Telesom green header. */
export function emailHtml(org: string, title: string, body: string, url: string) {
  return `<!doctype html><html><body style="margin:0;background:#f2f4f7;font-family:Arial,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#009639;color:#ffffff;padding:16px 24px;font-size:16px;font-weight:bold">${esc(org)} Data Collection</td></tr>
<tr><td style="padding:24px;color:#101828"><p style="font-size:18px;font-weight:bold;margin:0 0 12px">${esc(title)}</p>
<p style="font-size:14px;line-height:1.5;margin:0 0 20px;white-space:pre-line">${esc(body)}</p>
<a href="${esc(url)}" style="display:inline-block;background:#009639;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px">${esc(msg("notifications.email.button"))}</a></td></tr>
<tr><td style="padding:16px 24px;color:#667085;font-size:12px">${esc(msg("notifications.email.footer"))}</td></tr>
</table></td></tr></table></body></html>`;
}

/* ------------------------------ reading ------------------------------ */

async function hiddenTypes(userId: string) {
  const rows = await db.notificationPreference.findMany({ where: { userId, inApp: false }, select: { type: true } });
  return rows.map((r) => r.type).filter((t) => !ALWAYS_ON.includes(t as NotificationType));
}

export async function listNotifications(userId: string, q: { unread?: boolean; type?: string; page: number; perPage: number }) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    type: q.type ? q.type : { notIn: await hiddenTypes(userId) },
    ...(q.unread ? { readAt: null } : {}),
  };
  const [total, data] = await Promise.all([
    db.notification.count({ where }),
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.perPage, take: q.perPage }),
  ]);
  return { data, meta: { page: q.page, perPage: q.perPage, total, lastPage: Math.max(1, Math.ceil(total / q.perPage)) } };
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null, type: { notIn: await hiddenTypes(userId) } } });
}

export async function markRead(userId: string, input: { ids?: string[]; all?: boolean }) {
  const r = await db.notification.updateMany({ where: { userId, readAt: null, ...(input.all ? {} : { id: { in: input.ids ?? [] } }) }, data: { readAt: new Date() } });
  return r.count;
}

export async function getPreferences(userId: string) {
  const rows = await db.notificationPreference.findMany({ where: { userId } });
  return NOTIFICATION_TYPES.map((type) => {
    const p = rows.find((r) => r.type === type);
    return { type, inApp: ALWAYS_ON.includes(type) ? true : (p?.inApp ?? true), email: p?.email ?? EMAIL_BY_DEFAULT.includes(type), locked: ALWAYS_ON.includes(type) };
  });
}

export async function setPreferences(userId: string, prefs: { type: NotificationType; inApp: boolean; email: boolean }[]) {
  await db.$transaction(
    prefs.map((p) =>
      db.notificationPreference.upsert({
        where: { userId_type: { userId, type: p.type } },
        update: { inApp: ALWAYS_ON.includes(p.type) ? true : p.inApp, email: p.email },
        create: { userId, type: p.type, inApp: ALWAYS_ON.includes(p.type) ? true : p.inApp, email: p.email },
      }),
    ),
  );
  return getPreferences(userId);
}
