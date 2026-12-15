import { db } from "../db";
import { loadDefinition } from "../services/surveys";
import type { OptionDef, QuestionDef, SurveyDefinition } from "../survey-engine";

/**
 * The questions of a survey across every version that has responses
 * (spec §5.4): grouped by key, the current version's order first, then
 * questions that were removed. Options are merged by key.
 */
export interface MergedQuestion extends QuestionDef {
  removed: boolean;
  optionChange: { version: number; missingInOlder: string[] } | null;
}

export interface MergedSurvey {
  current: SurveyDefinition;
  questions: MergedQuestion[];
  versions: { id: string; versionNo: number }[];
}

export async function mergedQuestions(surveyId: string, currentVersionId: string): Promise<MergedSurvey> {
  const used = await db.response.findMany({ where: { surveyId }, distinct: ["versionId"], select: { versionId: true } });
  const ids = [...new Set([currentVersionId, ...used.map((u) => u.versionId)])];
  const versions = (await db.surveyVersion.findMany({ where: { id: { in: ids } }, select: { id: true, versionNo: true } })).sort((a, b) => a.versionNo - b.versionNo);
  const defs = new Map(await Promise.all(versions.map(async (v) => [v.id, await loadDefinition(v.id)] as const)));
  const current = defs.get(currentVersionId)!;

  const order: QuestionDef[] = [...current.questions];
  const seen = new Set(order.map((q) => q.key));
  // Removed questions: newest version that had them.
  for (const v of [...versions].reverse()) {
    for (const q of defs.get(v.id)!.questions) {
      if (!seen.has(q.key)) {
        seen.add(q.key);
        order.push(q);
      }
    }
  }

  const questions = order.map((q): MergedQuestion => {
    const inVersions = versions.filter((v) => defs.get(v.id)!.questions.some((x) => x.key === q.key));
    const options: OptionDef[] = [...q.options];
    for (const v of inVersions) {
      for (const o of defs.get(v.id)!.questions.find((x) => x.key === q.key)!.options) {
        if (!options.some((x) => x.key === o.key)) options.push(o);
      }
    }
    let optionChange: MergedQuestion["optionChange"] = null;
    for (let i = 1; i < inVersions.length; i++) {
      const before = defs.get(inVersions[i - 1].id)!.questions.find((x) => x.key === q.key)!.options.map((o) => o.key).sort().join();
      const after = defs.get(inVersions[i].id)!.questions.find((x) => x.key === q.key)!.options.map((o) => o.key).sort().join();
      if (before !== after) {
        const first = new Set(defs.get(inVersions[0].id)!.questions.find((x) => x.key === q.key)!.options.map((o) => o.key));
        optionChange = { version: inVersions[i].versionNo, missingInOlder: options.filter((o) => !first.has(o.key)).map((o) => o.key) };
      }
    }
    return { ...q, options, removed: !current.questions.some((x) => x.key === q.key), optionChange };
  });

  return { current, questions, versions };
}
