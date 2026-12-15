import type { Tx } from "../db";

/**
 * Keeping completed counts in step (spec §6–8). A response is "counted"
 * when it is COMPLETED, not a test, not rejected and not deleted.
 */
export interface CountedResponse {
  surveyId: string;
  regionId: string | null;
  shareLinkId: string | null;
  /** Field assignment (Phase 5). */
  assignmentId?: string | null;
  status: string;
  isTest: boolean;
  qualityStatus: string;
  deletedAt: Date | null;
}

export function isCounted(r: CountedResponse) {
  return r.status === "COMPLETED" && !r.isTest && r.qualityStatus !== "REJECTED" && !r.deletedAt;
}

/** Adds `delta` (+1/−1) to the survey, region quota and share link counts. */
export async function adjustCounts(tx: Tx, r: Pick<CountedResponse, "surveyId" | "regionId" | "shareLinkId" | "assignmentId">, delta: 1 | -1) {
  const op = delta > 0 ? { increment: 1 } : { decrement: 1 };
  await tx.survey.updateMany({ where: { id: r.surveyId, ...(delta < 0 ? { completedCount: { gt: 0 } } : {}) }, data: { completedCount: op } });
  if (r.regionId) {
    await tx.surveyQuota.updateMany({
      where: { surveyId: r.surveyId, regionId: r.regionId, ...(delta < 0 ? { achieved: { gt: 0 } } : {}) },
      data: { achieved: op },
    });
  }
  if (r.shareLinkId) {
    await tx.shareLink.updateMany({ where: { id: r.shareLinkId, ...(delta < 0 ? { completes: { gt: 0 } } : {}) }, data: { completes: op } });
  }
  if (r.assignmentId) {
    await tx.fieldAssignment.updateMany({ where: { id: r.assignmentId, ...(delta < 0 ? { completedCount: { gt: 0 } } : {}) }, data: { completedCount: op } });
    if (delta > 0) {
      // Reaching the target completes the assignment automatically.
      await tx.$executeRaw`
        UPDATE field_assignments SET status = 'COMPLETED'
        WHERE id = ${r.assignmentId} AND status IN ('NOT_STARTED', 'IN_PROGRESS') AND completedCount >= target`;
    }
  }
}
