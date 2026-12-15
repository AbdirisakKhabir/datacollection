import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import type { QuestionDef } from "../survey-engine";
import { startNewVersion } from "./survey-drafts";
import { findSurveyForUser } from "./surveys";
import { loadVersionTree, toDraftTree } from "./survey-tree";

export async function listVersions(actor: CurrentUser, surveyId: string) {
  const survey = await findSurveyForUser(actor, surveyId);
  const versions = await db.surveyVersion.findMany({
    where: { surveyId },
    orderBy: { versionNo: "desc" },
    select: {
      id: true,
      versionNo: true,
      status: true,
      changeNote: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      publishedBy: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  });
  return versions.map((v) => ({
    id: v.id,
    versionNo: v.versionNo,
    status: v.status,
    changeNote: v.changeNote,
    publishedAt: v.publishedAt,
    publishedBy: v.publishedBy,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    questionCount: v._count.questions,
    isCurrent: v.id === survey.currentVersionId,
  }));
}

export async function getVersion(actor: CurrentUser, surveyId: string, versionId: string) {
  const survey = await findSurveyForUser(actor, surveyId);
  const version = await loadVersionTree(versionId);
  if (!version || version.surveyId !== surveyId) throw new NotFoundError(msg("api.versionNotFound"));
  return { ...toDraftTree(version, survey), readOnly: version.status !== "DRAFT" };
}

export interface QuestionChange {
  key: string;
  /** What changed: text, type, required, options, logic, display, settings. */
  fields: string[];
  before: QuestionDef;
  after: QuestionDef;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Questions added, removed and changed between two versions, matched by key. */
export async function compareVersions(actor: CurrentUser, surveyId: string, aId: string, bId: string) {
  const [a, b] = await Promise.all([getVersion(actor, surveyId, aId), getVersion(actor, surveyId, bId)]);
  const aMap = new Map(a.questions.map((q) => [q.key, q]));
  const bMap = new Map(b.questions.map((q) => [q.key, q]));

  const added = b.questions.filter((q) => !aMap.has(q.key));
  const removed = a.questions.filter((q) => !bMap.has(q.key));
  const changed: QuestionChange[] = [];
  for (const after of b.questions) {
    const before = aMap.get(after.key);
    if (!before) continue;
    const fields: string[] = [];
    if (!same(before.texts, after.texts)) fields.push("text");
    if (before.type !== after.type) fields.push("type");
    if (before.isRequired !== after.isRequired) fields.push("required");
    if (!same(before.options, after.options)) fields.push("options");
    if (!same(before.rules, after.rules)) fields.push("logic");
    if (!same(before.displayConditions, after.displayConditions)) fields.push("display");
    const settings = ["minValue", "maxValue", "maxLength", "minSelections", "maxSelections", "allowOther", "icon", "newPage"] as const;
    if (settings.some((k) => !same(before[k], after[k]))) fields.push("settings");
    if (fields.length) changed.push({ key: after.key, fields, before, after });
  }
  const moved = b.questions
    .filter((q) => aMap.has(q.key))
    .filter((q) => a.questions.findIndex((x) => x.key === q.key) !== b.questions.findIndex((x) => x.key === q.key))
    .map((q) => q.key);

  return {
    a: { id: a.versionId, versionNo: a.versionNo, status: a.status },
    b: { id: b.versionId, versionNo: b.versionNo, status: b.status },
    textsChanged: !same(a.texts, b.texts) || !same(a.style, b.style),
    added,
    removed,
    changed,
    moved,
  };
}

/** Copies an old version into a new draft (only when no draft exists). */
export async function restoreVersion(actor: CurrentUser, surveyId: string, versionId: string) {
  await getVersion(actor, surveyId, versionId);
  return startNewVersion(actor, surveyId, versionId);
}
