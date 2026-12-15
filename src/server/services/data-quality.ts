import type { ResponseFilter, ReviewData } from "@/lib/validation/response";
import { requireStepUp, BULK_REJECT_STEP_UP } from "../security/step-up";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import { formatNumber } from "../quality/checks";
import { invalidateSurvey } from "../analytics/cache";
import { logActivity } from "./activity-log";
import { adjustCounts, isCounted } from "./quotas";
import { responseWhere } from "./responses";
import { surveyScopeWhere } from "./surveys";

/**
 * Reviewing flagged responses (spec §9). Approving keeps a response in the
 * counts; rejecting takes it out (and frees its quota place).
 */

export async function qualitySummary(actor: CurrentUser, f: ResponseFilter) {
  const where = responseWhere(actor, { ...f, quality: undefined, flag: undefined });
  const completed = { AND: [where, { status: "COMPLETED" as const }] };
  const [byQuality, byFlag] = await Promise.all([
    db.response.groupBy({ by: ["qualityStatus"], where: completed, _count: { _all: true } }),
    db.qualityFlag.groupBy({ by: ["code"], where: { response: { AND: [completed, { qualityStatus: "FLAGGED" }] } }, _count: { _all: true } }),
  ]);
  const q = Object.fromEntries(byQuality.map((x) => [x.qualityStatus, x._count._all])) as Record<string, number>;
  return {
    flagged: q.FLAGGED ?? 0,
    approved: q.APPROVED ?? 0,
    rejected: q.REJECTED ?? 0,
    ok: q.OK ?? 0,
    byFlag: byFlag.map((x) => ({ code: x.code, count: x._count._all })).sort((a, b) => b.count - a.count),
  };
}

/** Approves or rejects responses (at most 100), each in its own transaction. */
export async function reviewResponses(actor: CurrentUser, ids: string[], input: ReviewData) {
  // Phase 7 §3.4: rejecting more than 20 at once needs a fresh confirmation.
  if (input.decision === "reject" && ids.length > BULK_REJECT_STEP_UP) await requireStepUp(actor, "responses.bulkReject");
  const responses = await db.response.findMany({
    where: { id: { in: ids }, deletedAt: null, status: "COMPLETED", survey: surveyScopeWhere(actor) },
    include: { survey: { select: { code: true } } },
  });
  if (responses.length === 0) throw new NotFoundError(msg("api.responseNotFound"));
  const qualityStatus = input.decision === "approve" ? ("APPROVED" as const) : ("REJECTED" as const);
  const reason = input.decision === "reject" ? (input.reason ?? null) : null;
  let changed = 0;

  for (const r of responses) {
    if (r.qualityStatus === qualityStatus && r.rejectReason === reason) continue;
    await db.$transaction(async (tx) => {
      const updated = await tx.response.updateMany({
        where: { id: r.id, qualityStatus: r.qualityStatus },
        data: { qualityStatus, reviewedById: actor.id, reviewedAt: new Date(), rejectReason: reason },
      });
      if (updated.count === 0) return; // someone else reviewed it just now
      const was = isCounted(r);
      const now = isCounted({ ...r, qualityStatus });
      if (was !== now) await adjustCounts(tx, r, now ? 1 : -1);
      const ref = formatNumber(r.number);
      await logActivity(
        {
          action: input.decision === "approve" ? "approved" : "rejected",
          module: "data_quality",
          subject: { type: "Response", id: r.id, label: `${ref} (${r.survey.code})` },
          description:
            input.decision === "approve"
              ? msg("activity.data_quality.approved", { ref, code: r.survey.code })
              : reason
                ? msg("activity.data_quality.rejected_reason", { ref, code: r.survey.code, reason })
                : msg("activity.data_quality.rejected", { ref, code: r.survey.code }),
          changes: { qualityStatus: { old: r.qualityStatus, new: qualityStatus }, ...(reason ? { rejectReason: { old: r.rejectReason, new: reason } } : {}) },
        },
        { tx, actor },
      );
      changed++;
    });
  }
  // Results of closed surveys are cached for an hour: drop them.
  for (const surveyId of new Set(responses.map((r) => r.surveyId))) invalidateSurvey(surveyId);
  return { changed, total: responses.length };
}
