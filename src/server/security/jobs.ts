import type { CronName } from "../cron/track";
import { db } from "../db";
import { msg } from "../messages";
import { updateSettingRaw } from "../settings";
import { logActivity } from "../services/activity-log";
import { deactivateUnusedAccounts, reviewHousekeeping } from "./access-reviews";
import { dailySummary } from "./alerts";
import { deleteExpiredDownloads } from "./exports";
import { verifyChain } from "./log-chain";
import { onLogChainChecked, pruneSecurityEvents, runPeriodicDetectors } from "./monitor";

/** The work behind /api/cron/security (Phase 7 §8, §4.2, §4.1). */
export async function runSecurityJob(job: CronName, now = new Date()) {
  if (job === "security-summary") return dailySummary(now);
  if (job === "security-nightly") return nightly(now);
  const detectors = await runPeriodicDetectors(now);
  const downloads = await deleteExpiredDownloads(now);
  return { alerts: detectors.alerts, downloadsRemoved: downloads };
}

async function nightly(now: Date) {
  const chain = await verifyChain(db);
  await updateSettingRaw("security.lastChainCheck", chain, null);
  await onLogChainChecked(chain);
  if (chain.ok) {
    await logActivity(
      { action: "log_chain_verified", module: "security", subject: null, description: msg("activity.security.log_chain_verified", { count: chain.checked.toLocaleString("en") }) },
      { actor: { id: null, name: "System" }, meta: { ip: null, userAgent: null } },
    );
  }
  const unused = await deactivateUnusedAccounts(now);
  const reviews = await reviewHousekeeping(now);
  const events = await pruneSecurityEvents(now);
  // Sessions and approvals nobody can use any more.
  const old = new Date(now.getTime() - 30 * 86_400_000);
  const sessions = (await db.userSession.deleteMany({ where: { OR: [{ revokedAt: { lt: old } }, { expiresAt: { lt: old } }] } })).count;
  await db.exportApproval.updateMany({ where: { status: { in: ["PENDING", "APPROVED"] }, expiresAt: { lt: now } }, data: { status: "REJECTED" } });
  return { chainOk: chain.ok, chainRows: chain.checked, deactivated: unused.deactivated, reviewStarted: reviews.started, reviewOverdue: reviews.overdue, eventsPruned: events, sessionsPruned: sessions };
}
