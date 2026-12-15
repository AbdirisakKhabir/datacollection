import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "../services/activity-log";
import { requireStepUp } from "./step-up";

/** Admins end other users' sessions (Phase 7 §3.1, §12.1 Sessions tab). Step-up required. */
export async function endSessions(actor: CurrentUser, ids: string[], userId?: string) {
  await requireStepUp(actor, "sessions.revokeOther");
  const rows = await db.userSession.findMany({ where: { id: { in: ids }, revokedAt: null, ...(userId ? { userId } : {}) }, include: { user: { select: { id: true, name: true } } } });
  if (!rows.length) throw new NotFoundError(msg("api.notFound"));
  const now = new Date();
  await db.$transaction(async (tx) => {
    await tx.userSession.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { revokedAt: now, revokedBy: `admin:${actor.id}` } });
    for (const r of rows) {
      await logActivity(
        { action: "session_revoked", module: "auth", subject: { type: "User", id: r.user.id, label: r.user.name }, description: msg("activity.auth.session_revoked", { name: r.user.name }) },
        { tx, actor },
      );
    }
  });
  return { count: rows.length };
}
