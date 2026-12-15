import { cookies } from "next/headers";
import { db } from "../db";
import { logger } from "../logger";
import { msg } from "../messages";
import type { RequestMeta } from "../request-context";
import { getSettings } from "../settings";
import { logActivity } from "../services/activity-log";
import { createSession, describeAgent, deviceHash, KNOWN_DEVICE_COOKIE, newDeviceCookie } from "./sessions";

/**
 * After a successful web login: the session row (§3.1) and the known-device
 * check (§3.3). A browser not seen for this user in the last 90 days gets a
 * notification and email, and a `new_device_login` log entry.
 */
export async function startWebSession(userId: string, meta: RequestMeta, now = new Date()) {
  let jar: Awaited<ReturnType<typeof cookies>> | null = null;
  try {
    jar = await cookies();
  } catch {
    /* outside a request (tests) */
  }
  let cookie = jar?.get(KNOWN_DEVICE_COOKIE)?.value ?? "";
  if (!/^[\w-]{20,64}$/.test(cookie)) cookie = newDeviceCookie();
  const hash = deviceHash(cookie);
  const session = await createSession(userId, meta, hash, now);
  try {
    await recordDevice(userId, hash, meta, now);
  } catch (err) {
    logger.warn({ err }, "known-device check failed");
  }
  try {
    jar?.set(KNOWN_DEVICE_COOKIE, cookie, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.APP_ENV === "production" || process.env.APP_ENV === "staging",
      path: "/",
      maxAge: 400 * 86_400,
    });
  } catch {
    /* read-only cookie store */
  }
  return session;
}

/** Returns true when the device was new (and the user was told). */
export async function recordDevice(userId: string, hash: string, meta: RequestMeta, now = new Date()): Promise<boolean> {
  const { "security.newDeviceDays": days } = await getSettings(["security.newDeviceDays"]);
  const known = await db.knownDevice.findUnique({ where: { userId_deviceHash: { userId, deviceHash: hash } } });
  const recent = known && now.getTime() - known.lastSeen.getTime() <= days * 86_400_000;
  await db.knownDevice.upsert({
    where: { userId_deviceHash: { userId, deviceHash: hash } },
    update: { lastSeen: now },
    create: { userId, deviceHash: hash, firstSeen: now, lastSeen: now },
  });
  if (recent) return false;
  // A brand-new account's first sign-in is not news.
  const others = await db.knownDevice.count({ where: { userId, deviceHash: { not: hash } } });
  if (!known && others === 0) return false;

  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true } });
  const device = describeAgent(meta.userAgent).label;
  const tz = (await getSettings(["org.timeZone"]))["org.timeZone"];
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(now);
  await logActivity(
    { action: "new_device_login", module: "auth", subject: { type: "User", id: user.id, label: user.name }, description: msg("activity.auth.new_device_login", { device }) },
    { actor: user, meta },
  );
  const { notify } = await import("../services/notifications");
  await notify({
    type: "account_security",
    userIds: [user.id],
    title: msg("notifications.messages.new_device.title"),
    body: msg("notifications.messages.new_device.body", { device, when }),
    link: "/account/sessions",
    dedupeKey: `new_device:${hash.slice(0, 16)}:${now.toISOString().slice(0, 13)}`,
  });
  return true;
}
