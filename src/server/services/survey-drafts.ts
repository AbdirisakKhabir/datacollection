import type { DraftSaveData } from "@/lib/validation/survey";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, NotFoundError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "./activity-log";
import { draftOf, enabledLanguages, findSurveyForUser } from "./surveys";
import {
  copyVersionContent,
  loadVersionTree,
  toDraftTree,
  writeVersionContent,
  type DraftTree,
} from "./survey-tree";

/** At most one "Edited the draft" entry per user per survey in this window. */
const DRAFT_LOG_WINDOW_MS = 15 * 60_000;

/**
 * The tree the builder works on: the draft if there is one, otherwise the
 * current published version (read-only).
 */
export async function getDraft(
  actor: CurrentUser,
  surveyId: string,
): Promise<DraftTree & { readOnly: boolean }> {
  const survey = await findSurveyForUser(actor, surveyId);
  const versionId = draftOf(survey)?.id ?? survey.currentVersionId;
  if (!versionId) throw new NotFoundError(msg("api.versionNotFound"));
  const version = await loadVersionTree(versionId);
  if (!version) throw new NotFoundError(msg("api.versionNotFound"));
  return { ...toDraftTree(version, survey), readOnly: version.status !== "DRAFT" };
}

export async function saveDraft(actor: CurrentUser, surveyId: string, input: DraftSaveData) {
  const survey = await findSurveyForUser(actor, surveyId);
  if (survey.status === "ARCHIVED") throw new ConflictError(msg("api.surveyArchivedReadOnly"));
  const draft = draftOf(survey);
  if (!draft) throw new ConflictError(msg("api.versionReadOnly"));
  const languages = enabledLanguages(survey);

  const revision = await db.$transaction(
    async (tx) => {
      // Bump the revision only if nobody saved since this client loaded it.
      const bumped = await tx.surveyVersion.updateMany({
        where: { id: draft.id, status: "DRAFT", revision: input.revision },
        data: { revision: { increment: 1 } },
      });
      if (bumped.count === 0) {
        const current = await tx.surveyVersion.findUnique({ where: { id: draft.id }, select: { status: true } });
        throw new ConflictError(
          current?.status === "DRAFT" ? msg("api.draftConflict") : msg("api.versionReadOnly"),
        );
      }
      await writeVersionContent(tx, draft.id, input, languages);
      await tx.survey.update({ where: { id: surveyId }, data: { updatedById: actor.id } });

      const recent = await tx.activityLog.findFirst({
        where: {
          module: "surveys",
          action: "draft_edited",
          subjectId: surveyId,
          userId: actor.id,
          createdAt: { gte: new Date(Date.now() - DRAFT_LOG_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (!recent) {
        await logActivity(
          {
            action: "draft_edited",
            module: "surveys",
            subject: { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` },
            description: msg("activity.surveys.draft_edited", { code: survey.code }),
          },
          { tx, actor },
        );
      }
      return input.revision + 1;
    },
    { timeout: 60_000 },
  );
  return { revision };
}

/** "Edit survey": copies the published version into a new draft. */
export async function startNewVersion(actor: CurrentUser, surveyId: string, fromVersionId?: string) {
  const survey = await findSurveyForUser(actor, surveyId);
  if (survey.status === "ARCHIVED") throw new ConflictError(msg("api.surveyArchivedReadOnly"));
  if (draftOf(survey)) throw new ConflictError(msg("api.draftExists"));
  const sourceId = fromVersionId ?? survey.currentVersionId;
  if (!sourceId) throw new ConflictError(msg("api.versionNotFound"));
  const source = await db.surveyVersion.findFirst({ where: { id: sourceId, surveyId }, select: { id: true, versionNo: true } });
  if (!source) throw new NotFoundError(msg("api.versionNotFound"));

  const versionNo = await db.$transaction(
    async (tx) => {
      const last = await tx.surveyVersion.aggregate({ where: { surveyId }, _max: { versionNo: true } });
      const no = (last._max.versionNo ?? 0) + 1;
      const version = await tx.surveyVersion.create({ data: { surveyId, versionNo: no, status: "DRAFT" } });
      await copyVersionContent(tx, source.id, version.id, survey, enabledLanguages(survey));
      await logActivity(
        fromVersionId
          ? {
              action: "version_restored",
              module: "surveys",
              subject: { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` },
              description: msg("activity.surveys.version_restored", { code: survey.code, version: source.versionNo }),
              changes: { restoredFrom: { old: null, new: source.versionNo }, newVersion: { old: null, new: no } },
            }
          : {
              action: "new_version",
              module: "surveys",
              subject: { type: "Survey", id: surveyId, label: `${survey.code} ${survey.title}` },
              description: msg("activity.surveys.new_version", { code: survey.code, version: no }),
            },
        { tx, actor },
      );
      return no;
    },
    { timeout: 60_000 },
  );
  return { versionNo };
}

/** Throws away the draft of an already-published survey. */
export async function discardDraft(actor: CurrentUser, surveyId: string) {
  const survey = await findSurveyForUser(actor, surveyId);
  const draft = draftOf(survey);
  if (!draft) throw new ConflictError(msg("api.noDraft"));
  if (!survey.currentVersionId) throw new ConflictError(msg("api.cannotDiscardOnlyDraft"));
  await db.surveyVersion.delete({ where: { id: draft.id } });
}
