import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { UnauthorizedError } from "../errors";
import { json, route } from "../http";
import { logger } from "../logger";
import { msg } from "../messages";

/**
 * Scheduled jobs (spec Phase 6 §8.2). Every cron endpoint is wrapped in
 * trackCron(), which records a CronRun row (start, finish, success,
 * message, counts) so the System page can show each job's health.
 */

export const CRON_JOBS = {
  "survey-status": { everyMinutes: 1, lateAfterMinutes: 5 },
  reports: { everyMinutes: 5, lateAfterMinutes: 15 },
  notifications: { everyMinutes: 60, lateAfterMinutes: 75 },
  cleanup: { everyMinutes: 24 * 60, lateAfterMinutes: 25 * 60 },
  // Phase 7 §8: detectors and expired downloads; nightly checks; the 08:00 summary.
  security: { everyMinutes: 5, lateAfterMinutes: 15 },
  "security-nightly": { everyMinutes: 24 * 60, lateAfterMinutes: 25 * 60 },
  "security-summary": { everyMinutes: 24 * 60, lateAfterMinutes: 25 * 60 },
} as const;

export type CronName = keyof typeof CRON_JOBS;

export function cronAuthorized(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Runs `fn` and records the run, success or failure. */
export async function trackCron<T>(name: CronName, fn: () => Promise<T>): Promise<T> {
  const run = await db.cronRun.create({ data: { name } });
  const started = Date.now();
  try {
    const result = await fn();
    const counts = result && typeof result === "object" ? (JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue) : undefined;
    await db.cronRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), success: true, counts } });
    logger.info({ job: name, ms: Date.now() - started }, "cron job finished");
    return result;
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await db.cronRun.update({ where: { id: run.id }, data: { finishedAt: new Date(), success: false, message } }).catch(() => undefined);
    logger.error({ job: name, err: e }, "cron job failed");
    throw e;
  } finally {
    // Every run also checks that the other jobs are healthy (cheap, de-duplicated).
    const { checkJobsHealth } = await import("../services/system-health");
    await checkJobsHealth().catch((err) => logger.warn({ err }, "job health check failed"));
  }
}

/** A cron Route Handler: CRON_SECRET + tracking. `name` may depend on the request (one endpoint, several jobs). */
export function cronRoute<T>(name: CronName | ((req: NextRequest) => CronName), fn: (req: NextRequest) => Promise<T>) {
  return route(async (req) => {
    if (!cronAuthorized(req.headers.get("authorization"))) {
      // JOB_TAMPERING detector: repeated calls with a wrong secret.
      const { recordEvent } = await import("../security/monitor");
      const { clientAddress } = await import("../request-context");
      await recordEvent("cron_bad_secret", { ipAddress: clientAddress(req.headers), subject: req.nextUrl.pathname });
      throw new UnauthorizedError(msg("api.cronUnauthorized"));
    }
    return json(await trackCron(typeof name === "function" ? name(req) : name, () => fn(req)));
  });
}
