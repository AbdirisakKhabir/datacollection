import { db } from "../db";
import { msg } from "../messages";
import { loadDefinition } from "../services/surveys";
import {
  checkDuplicateDevice,
  checkDuplicatePhone,
  checkGibberish,
  checkSameIpBurst,
  checkStraightLining,
  checkTooFast,
  type Flag,
  type Say,
  type ScaleAnswer,
} from "./checks";
import { getSettings } from "../settings";
import { QUALITY_LIMITS } from "./limits";

const say: Say = (code, params) => msg(`quality.reasons.${code}`, params);

/**
 * Runs every quality check on a completed response and stores the flags.
 * Never blocks the respondent; any failure only sets FLAGGED.
 */
export async function runQualityChecks(responseId: string, extra: (Omit<Flag, "code"> & { code: string; info?: boolean })[] = []): Promise<{ code: string; reason: string }[]> {
  const r = await db.response.findUnique({
    where: { id: responseId },
    include: { answers: true, survey: { select: { minCompletionSeconds: true, allowMultipleAnswers: true } } },
  });
  if (!r || r.status !== "COMPLETED" || r.isTest) return [];
  const def = await loadDefinition(r.versionId);
  // Limits from Settings › Data quality; changes apply to responses checked afterwards.
  const s = await getSettings(["quality.tooFastSecondsPerQuestion", "quality.sameNetworkPerHour", "quality.straightLineMinQuestions", "quality.enabledChecks"]);
  const enabled = new Set<string>(s["quality.enabledChecks"]);
  const others = { surveyId: r.surveyId, id: { not: r.id }, status: "COMPLETED" as const, isTest: false, deletedAt: null };

  const answered = r.answers.filter((a) => a.status === "ANSWERED");
  const flags: (Flag | null)[] = [];
  flags.push(checkTooFast(r.durationSeconds ?? 0, answered.length, r.survey.minCompletionSeconds, say, s["quality.tooFastSecondsPerQuestion"]));

  if (r.phoneHash) {
    const dup = await db.response.findFirst({
      where: { ...others, phoneHash: r.phoneHash, qualityStatus: { not: "REJECTED" } },
      orderBy: { number: "asc" },
      select: { number: true },
    });
    flags.push(checkDuplicatePhone(dup?.number ?? null, say));
  }
  if (r.deviceId && r.survey.allowMultipleAnswers) {
    const dup = await db.response.findFirst({ where: { ...others, deviceId: r.deviceId }, orderBy: { number: "asc" }, select: { number: true } });
    flags.push(checkDuplicateDevice(dup?.number ?? null, say));
  }
  if (r.ipHash && r.completedAt) {
    const since = new Date(r.completedAt.getTime() - QUALITY_LIMITS.SAME_IP_WINDOW_MINUTES * 60_000);
    const count = await db.response.count({
      where: { surveyId: r.surveyId, status: "COMPLETED", isTest: false, deletedAt: null, ipHash: r.ipHash, completedAt: { gte: since, lte: r.completedAt } },
    });
    flags.push(checkSameIpBurst(count, say, s["quality.sameNetworkPerHour"]));
  }

  // Positions along each scale, in path order.
  const byKey = new Map(answered.map((a) => [a.questionKey, a]));
  const scale: ScaleAnswer[] = [];
  for (const key of r.path as string[]) {
    const a = byKey.get(key);
    const q = def.questions.find((x) => x.key === key);
    if (!a || !q) continue;
    if (q.type === "RATING" && a.valueNumber != null) scale.push({ type: "RATING", position: a.valueNumber - 1 });
    if (q.type === "NPS" && a.valueNumber != null) scale.push({ type: "NPS", position: a.valueNumber });
    if (q.type === "SINGLE_CHOICE") {
      const key0 = (a.valueOptions as string[] | null)?.[0];
      const i = q.options.findIndex((o) => o.key === key0);
      if (i >= 0) scale.push({ type: "SINGLE_CHOICE", position: i });
    }
  }
  flags.push(checkStraightLining(scale, say, s["quality.straightLineMinQuestions"]));
  flags.push(
    checkGibberish(
      answered.filter((a) => a.valueText).map((a) => ({ key: a.questionKey, text: a.valueText! })),
      say,
    ),
  );

  const found: { code: string; reason: string; info?: boolean }[] = [...flags.filter((f): f is Flag => f !== null), ...extra].filter((f) => enabled.has(f.code));
  if (found.length) {
    // Information-only flags (e.g. LATE_SYNC) are recorded but don't flag the response alone.
    const flagged = found.some((f) => !f.info);
    await db.$transaction([
      db.qualityFlag.createMany({ data: found.map((f) => ({ responseId, code: f.code, reason: f.reason.slice(0, 255) })) }),
      ...(flagged ? [db.response.update({ where: { id: responseId }, data: { qualityStatus: "FLAGGED" } })] : []),
    ]);
  }
  return found;
}
