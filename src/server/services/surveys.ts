import type { Prisma, SurveyStatus } from "@/generated/prisma/client";
import type { Paginated } from "@/lib/validation/common";
import type {
  SurveyListQuery,
  SurveySettingsData,
} from "@/lib/validation/survey";
import { SURVEY_STATUSES } from "@/lib/validation/survey";
import type { CurrentUser } from "../authorize";
import { db, type Tx } from "../db";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import type { Channel, SurveyDefinition } from "../survey-engine";
import { diffFields, logActivity } from "./activity-log";
import { assertCategoryUsable } from "./survey-categories";
import {
  copyVersionContent,
  loadVersionTree,
  toDefinition,
  writeVersionContent,
} from "./survey-tree";

/* ------------------------------ access ------------------------------ */

/** Region scope: users with selected regions see surveys that target all regions or one of theirs. */
export function surveyScopeWhere(user: Pick<CurrentUser, "regionScope" | "regionIds">): Prisma.SurveyWhereInput {
  if (user.regionScope === "ALL") return {};
  return {
    OR: [{ regionTarget: "ALL" }, { regions: { some: { regionId: { in: user.regionIds } } } }],
  };
}

export const surveyDetailInclude = {
  category: { select: { id: true, name: true, isActive: true } },
  languages: true,
  channels: true,
  regions: { include: { region: { select: { id: true, name: true, code: true } } } },
  quotas: { include: { region: { select: { id: true, name: true, code: true } } } },
  createdBy: { select: { id: true, name: true } },
  currentVersion: {
    select: {
      id: true,
      versionNo: true,
      publishedAt: true,
      changeNote: true,
      publishedBy: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  },
  versions: {
    where: { status: "DRAFT" },
    select: { id: true, versionNo: true, revision: true, updatedAt: true },
  },
} satisfies Prisma.SurveyInclude;

export type SurveyWithDetail = Prisma.SurveyGetPayload<{ include: typeof surveyDetailInclude }>;

/** Loads a survey the user may see, or throws 404. */
export async function findSurveyForUser(user: CurrentUser, id: string): Promise<SurveyWithDetail> {
  const survey = await db.survey.findFirst({
    where: { id, ...surveyScopeWhere(user) },
    include: surveyDetailInclude,
  });
  if (!survey) throw new NotFoundError(msg("api.surveyNotFound"));
  return survey;
}

/** Key that new surveys store their texts under. Fixed texts are English; questions can be in any language. */
export const DEFAULT_TEXT_LANGUAGE = "en";

/** A survey has one language: the one its questions are written in (stored as `defaultLanguage`). */
export function enabledLanguages(survey: { defaultLanguage: string }) {
  return [survey.defaultLanguage];
}

export function draftOf(survey: SurveyWithDetail) {
  return survey.versions[0] ?? null;
}

export function surveySummary(survey: SurveyWithDetail) {
  const draft = draftOf(survey);
  return {
    id: survey.id,
    code: survey.code,
    title: survey.title,
    description: survey.description,
    category: survey.category,
    status: survey.status,
    statusBeforeArchive: survey.statusBeforeArchive,
    defaultLanguage: survey.defaultLanguage,
    languages: enabledLanguages(survey),
    channels: survey.channels.map((c) => c.channel),
    regionTarget: survey.regionTarget,
    regions: survey.regions.map((r) => r.region),
    quotas: survey.quotas.map((q) => ({ regionId: q.regionId, region: q.region, target: q.target, achieved: q.achieved })),
    startAt: survey.startAt,
    endAt: survey.endAt,
    responseLimit: survey.responseLimit,
    minCompletionSeconds: survey.minCompletionSeconds,
    allowMultipleAnswers: survey.allowMultipleAnswers,
    askRegion: survey.askRegion,
    askCustomerType: survey.askCustomerType,
    askPhone: survey.askPhone,
    showBackButton: survey.showBackButton,
    botCheck: survey.botCheck,
    abandonAfterHours: survey.abandonAfterHours,
    completedCount: survey.completedCount,
    wasEverPublished: survey.wasEverPublished,
    createdBy: survey.createdBy,
    createdAt: survey.createdAt,
    updatedAt: survey.updatedAt,
    currentVersion: survey.currentVersion
      ? {
          id: survey.currentVersion.id,
          versionNo: survey.currentVersion.versionNo,
          publishedAt: survey.currentVersion.publishedAt,
          publishedBy: survey.currentVersion.publishedBy,
          changeNote: survey.currentVersion.changeNote,
          questionCount: survey.currentVersion._count.questions,
        }
      : null,
    draft: draft ? { id: draft.id, versionNo: draft.versionNo, revision: draft.revision, updatedAt: draft.updatedAt } : null,
  };
}

export type SurveySummary = ReturnType<typeof surveySummary>;

export async function getSurvey(user: CurrentUser, id: string) {
  return surveySummary(await findSurveyForUser(user, id));
}

/* ------------------------------ list ------------------------------ */

function listWhere(user: CurrentUser, query: SurveyListQuery): Prisma.SurveyWhereInput {
  const and: Prisma.SurveyWhereInput[] = [surveyScopeWhere(user)];
  if (query.search) {
    and.push({ OR: [{ title: { contains: query.search } }, { code: { contains: query.search } }] });
  }
  if (query.channel) and.push({ channels: { some: { channel: query.channel } } });
  if (query.categoryId) and.push({ categoryId: query.categoryId });
  if (query.createdById) and.push({ createdById: query.createdById });
  if (query.dateFrom || query.dateTo) {
    and.push({
      createdAt: {
        ...(query.dateFrom ? { gte: query.dateFrom } : {}),
        ...(query.dateTo ? { lte: query.dateTo } : {}),
      },
    });
  }
  return { AND: and };
}

export async function listSurveys(user: CurrentUser, query: SurveyListQuery) {
  const base = listWhere(user, query);
  const where: Prisma.SurveyWhereInput = {
    AND: [
      base,
      query.status
        ? { status: query.status }
        : query.includeArchived
          ? {}
          : { status: { not: "ARCHIVED" } },
    ],
  };

  const [total, rows, grouped] = await Promise.all([
    db.survey.count({ where }),
    db.survey.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
        channels: true,
        languages: true,
        createdBy: { select: { id: true, name: true } },
        currentVersion: { select: { versionNo: true } },
        versions: { where: { status: "DRAFT" }, select: { versionNo: true } },
      },
      orderBy: [{ [query.sort]: query.direction }, { id: "desc" }],
      skip: (query.page - 1) * query.perPage,
      take: query.perPage,
    }),
    db.survey.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
  ]);

  const counts = Object.fromEntries(SURVEY_STATUSES.map((s) => [s, 0])) as Record<SurveyStatus, number>;
  for (const g of grouped) counts[g.status] = g._count._all;
  const all = SURVEY_STATUSES.filter((s) => s !== "ARCHIVED").reduce((n, s) => n + counts[s], 0);

  const result: Paginated<{
    id: string;
    code: string;
    title: string;
    category: { id: string; name: string } | null;
    status: SurveyStatus;
    channels: Channel[];
    languages: string[];
    startAt: Date | null;
    endAt: Date | null;
    versionNo: number | null;
    hasDraft: boolean;
    wasEverPublished: boolean;
    owner: { id: string; name: string };
    updatedAt: Date;
  }> & { counts: Record<SurveyStatus | "ALL", number> } = {
    data: rows.map((s) => ({
      id: s.id,
      code: s.code,
      title: s.title,
      category: s.category,
      status: s.status,
      channels: s.channels.map((c) => c.channel),
      languages: enabledLanguages(s),
      startAt: s.startAt,
      endAt: s.endAt,
      versionNo: s.currentVersion?.versionNo ?? s.versions[0]?.versionNo ?? null,
      hasDraft: s.versions.length > 0,
      wasEverPublished: s.wasEverPublished,
      owner: s.createdBy,
      updatedAt: s.updatedAt,
    })),
    meta: {
      page: query.page,
      perPage: query.perPage,
      total,
      lastPage: Math.max(1, Math.ceil(total / query.perPage)),
    },
    counts: { ...counts, ALL: all },
  };
  return result;
}

/** People who created surveys, for the list's "Created by" filter. */
export function surveyOwners(user: CurrentUser) {
  return db.user.findMany({
    where: { surveysCreated: { some: surveyScopeWhere(user) } },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

/* ------------------------------ create ------------------------------ */

/** Next code like SRV-2026-0004, generated inside the transaction. */
async function nextCode(tx: Tx, now = new Date()) {
  const prefix = `SRV-${now.getUTCFullYear()}-`;
  const last = await tx.survey.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  const n = last ? Number(last.code.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(4, "0")}`;
}

function isUniqueViolation(e: unknown) {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";
}

/** Retries a create when two people get the same survey code at once. */
async function withCodeRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= 4) throw e;
    }
  }
}

/** A scoped user's surveys must target their own regions. */
function defaultRegions(user: CurrentUser) {
  return user.regionScope === "SELECTED"
    ? { regionTarget: "SELECTED" as const, regionIds: user.regionIds }
    : { regionTarget: "ALL" as const, regionIds: [] as string[] };
}

export interface CreateSurveyData {
  title: string;
  categoryId?: string | null;
  description?: string | null;
  channels: Channel[];
  copyFromSurveyId?: string | null;
}

export async function createSurvey(actor: CurrentUser, input: CreateSurveyData) {
  const channels = [...new Set(input.channels)];
  const regions = defaultRegions(actor);
  await assertCategoryUsable(input.categoryId);

  let sourceVersionId: string | null = null;
  let source: SurveyWithDetail | null = null;
  if (input.copyFromSurveyId) {
    source = await findSurveyForUser(actor, input.copyFromSurveyId);
    sourceVersionId = draftOf(source)?.id ?? source.currentVersionId;
  }
  // One language per survey. Question texts are stored under this key; a copy keeps the source's
  // so its texts come along. The key doesn't limit what language the author writes in.
  const textLanguage = source?.defaultLanguage ?? DEFAULT_TEXT_LANGUAGE;
  const languages = [textLanguage];

  const id = await withCodeRetry(() =>
    db.$transaction(
      async (tx) => {
        const code = await nextCode(tx);
        const survey = await tx.survey.create({
          data: {
            code,
            title: input.title,
            categoryId: input.categoryId ?? null,
            description: input.description ?? null,
            defaultLanguage: textLanguage,
            regionTarget: regions.regionTarget,
            createdById: actor.id,
            updatedById: actor.id,
            languages: { create: languages.map((language) => ({ language })) },
            channels: { create: channels.map((channel) => ({ channel })) },
            regions: { create: regions.regionIds.map((regionId) => ({ regionId })) },
          },
        });
        const version = await tx.surveyVersion.create({
          data: { surveyId: survey.id, versionNo: 1, status: "DRAFT" },
        });
        if (sourceVersionId && source) {
          await copyVersionContent(tx, sourceVersionId, version.id, source, languages);
        } else {
          await writeVersionContent(tx, version.id, { texts: {}, questions: [] }, languages);
        }
        await logActivity(
          {
            action: "created",
            module: "surveys",
            subject: { type: "Survey", id: survey.id, label: `${code} ${input.title}` },
            description: msg("activity.surveys.created", { code, title: input.title }),
            changes: {
              title: { old: null, new: input.title },
              channels: { old: null, new: channels },
              ...(source ? { copiedFrom: { old: null, new: source.code } } : {}),
            },
          },
          { tx, actor },
        );
        return survey.id;
      },
      { timeout: 30_000 },
    ),
  );
  return getSurvey(actor, id);
}

export async function updateSurvey(
  actor: CurrentUser,
  id: string,
  input: { title: string; categoryId?: string | null; description?: string | null },
) {
  const survey = await findSurveyForUser(actor, id);
  if (survey.status === "ARCHIVED") throw new ConflictError(msg("api.surveyArchivedReadOnly"));
  await assertCategoryUsable(input.categoryId, survey.categoryId);
  const newCategory = input.categoryId
    ? await db.surveyCategory.findUnique({ where: { id: input.categoryId }, select: { name: true } })
    : null;
  const changes = diffFields(
    { title: survey.title, category: survey.category?.name ?? null, description: survey.description },
    { title: input.title, category: newCategory?.name ?? null, description: input.description ?? null },
  );
  if (Object.keys(changes).length === 0) return surveySummary(survey);

  await db.$transaction(async (tx) => {
    await tx.survey.update({
      where: { id },
      data: {
        title: input.title,
        categoryId: input.categoryId ?? null,
        description: input.description ?? null,
        updatedById: actor.id,
      },
    });
    await logActivity(
      {
        action: "updated",
        module: "surveys",
        subject: { type: "Survey", id, label: `${survey.code} ${input.title}` },
        description: changes.title
          ? msg("activity.surveys.renamed", { code: survey.code })
          : msg("activity.surveys.updated", { code: survey.code }),
        changes,
      },
      { tx, actor },
    );
  });
  return getSurvey(actor, id);
}

export async function deleteSurvey(actor: CurrentUser, id: string) {
  const survey = await findSurveyForUser(actor, id);
  if (survey.wasEverPublished) throw new ConflictError(msg("api.surveyPublishedNoDelete"));
  await db.$transaction(async (tx) => {
    await tx.survey.delete({ where: { id } });
    await logActivity(
      {
        action: "deleted",
        module: "surveys",
        subject: { type: "Survey", id, label: `${survey.code} ${survey.title}` },
        description: msg("activity.surveys.deleted", { title: survey.title }),
      },
      { tx, actor },
    );
  });
}

export async function duplicateSurvey(actor: CurrentUser, id: string) {
  const source = await findSurveyForUser(actor, id);
  const copy = await createSurvey(actor, {
    title: msg("surveys.copyOf", { title: source.title }).slice(0, 150),
    categoryId: source.category?.isActive === false ? null : source.categoryId,
    description: source.description,
    channels: source.channels.map((c) => c.channel),
    copyFromSurveyId: source.id,
  });
  // Same targeting as the original, within the actor's own scope.
  const keepRegions =
    actor.regionScope === "ALL" ||
    (source.regionTarget === "SELECTED" && source.regions.every((r) => actor.regionIds.includes(r.regionId)));
  await db.survey.update({
    where: { id: copy.id },
    data: {
      ...(keepRegions
        ? {
            regionTarget: source.regionTarget,
            regions: {
              deleteMany: {},
              create: source.regions.map((r) => ({ regionId: r.regionId })),
            },
          }
        : {}),
      responseLimit: source.responseLimit,
      minCompletionSeconds: source.minCompletionSeconds,
      allowMultipleAnswers: source.allowMultipleAnswers,
      askRegion: source.askRegion,
      askCustomerType: source.askCustomerType,
      askPhone: source.askPhone,
      showBackButton: source.showBackButton,
      botCheck: source.botCheck,
      abandonAfterHours: source.abandonAfterHours,
    },
  });
  await logActivity(
    {
      action: "duplicated",
      module: "surveys",
      subject: { type: "Survey", id: source.id, label: `${source.code} ${source.title}` },
      description: msg("activity.surveys.duplicated", { code: source.code, newCode: copy.code }),
      changes: { copy: { old: null, new: copy.code } },
    },
    { actor },
  );
  return getSurvey(actor, copy.id);
}

/* ------------------------------ settings ------------------------------ */

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export async function updateSettings(actor: CurrentUser, id: string, input: SurveySettingsData) {
  const survey = await findSurveyForUser(actor, id);
  if (survey.status === "ARCHIVED") throw new ConflictError(msg("api.surveyArchivedReadOnly"));

  // Scoped users can only target their own regions.
  if (actor.regionScope === "SELECTED") {
    if (input.regionTarget !== "SELECTED" || input.regionIds.some((r) => !actor.regionIds.includes(r))) {
      throw new ForbiddenError(msg("api.surveyRegionScope"));
    }
  }
  const regionIds = input.regionTarget === "SELECTED" ? [...new Set(input.regionIds)] : [];
  if (regionIds.length) {
    // Regions only; an inactive one can stay on a survey that already has it but can't be added.
    const had = new Set(survey.regions.map((r) => r.regionId));
    const found = await db.region.findMany({ where: { id: { in: regionIds }, type: "REGION" }, select: { id: true, isActive: true } });
    if (found.length !== regionIds.length) throw new ValidationError({ regionIds: [msg("api.regionNotFound")] });
    if (found.some((r) => !r.isActive && !had.has(r.id))) throw new ValidationError({ regionIds: [msg("api.regionInactive")] });
  }
  const quotaRegionIds = input.quotas.map((q) => q.regionId);
  if (new Set(quotaRegionIds).size !== quotaRegionIds.length) {
    throw new ValidationError({ quotas: [msg("api.duplicateQuota")] });
  }

  const languages = enabledLanguages(survey);
  const draft = draftOf(survey);

  let retryChanged = false;
  let draftTree: Awaited<ReturnType<typeof loadVersionTree>> = null;
  if (draft) draftTree = await loadVersionTree(draft.id);
  else if (survey.currentVersionId) draftTree = await loadVersionTree(survey.currentVersionId);
  const currentRetry = Object.fromEntries((draftTree?.texts ?? []).map((t) => [t.language, t.retry ?? ""]));
  if (input.retry) {
    retryChanged = Object.entries(input.retry).some(([l, v]) => (currentRetry[l] ?? "") !== v);
    if (retryChanged && !draft) throw new ConflictError(msg("api.surveyNeedsDraftForMessages"));
  }
  const currentConsent = Object.fromEntries((draftTree?.texts ?? []).map((t) => [t.language, t.consent ?? ""]));
  let consentChanged = false;
  if (input.consent) {
    consentChanged = Object.entries(input.consent).some(([l, v]) => (currentConsent[l] ?? "") !== v);
    if (consentChanged && !draft) throw new ConflictError(msg("api.surveyNeedsDraftForMessages"));
  }
  const web = {
    askRegion: input.askRegion ?? survey.askRegion,
    askCustomerType: input.askCustomerType ?? survey.askCustomerType,
    askPhone: input.askPhone ?? survey.askPhone,
    showBackButton: input.showBackButton ?? survey.showBackButton,
    botCheck: input.botCheck ?? survey.botCheck,
    abandonAfterHours: input.abandonAfterHours ?? survey.abandonAfterHours,
  };

  const before = {
    channels: survey.channels.map((c) => c.channel).sort(),
    startAt: iso(survey.startAt),
    endAt: iso(survey.endAt),
    regionTarget: survey.regionTarget,
    regions: survey.regions.map((r) => r.regionId).sort(),
    quotas: survey.quotas.map((q) => `${q.regionId}:${q.target}`).sort(),
    responseLimit: survey.responseLimit,
    minCompletionSeconds: survey.minCompletionSeconds,
    allowMultipleAnswers: survey.allowMultipleAnswers,
    askRegion: survey.askRegion,
    askCustomerType: survey.askCustomerType,
    askPhone: survey.askPhone,
    showBackButton: survey.showBackButton,
    botCheck: survey.botCheck,
    abandonAfterHours: survey.abandonAfterHours,
  };
  const after = {
    channels: [...new Set(input.channels)].sort(),
    startAt: iso(input.startAt),
    endAt: iso(input.endAt),
    regionTarget: input.regionTarget,
    regions: [...regionIds].sort(),
    quotas: input.quotas.map((q) => `${q.regionId}:${q.target}`).sort(),
    responseLimit: input.responseLimit,
    minCompletionSeconds: input.minCompletionSeconds,
    allowMultipleAnswers: input.allowMultipleAnswers,
    ...web,
  };
  const changes: Record<string, unknown> = diffFields(before, after);
  if (retryChanged) changes.retry = { old: currentRetry, new: input.retry };
  if (consentChanged) changes.consent = { old: currentConsent, new: input.consent };
  if (Object.keys(changes).length === 0) return surveySummary(survey);

  await db.$transaction(
    async (tx) => {
      await tx.survey.update({
        where: { id },
        data: {
          startAt: input.startAt,
          endAt: input.endAt,
          regionTarget: input.regionTarget,
          responseLimit: input.responseLimit,
          minCompletionSeconds: input.minCompletionSeconds,
          allowMultipleAnswers: input.allowMultipleAnswers,
          ...web,
          updatedById: actor.id,
          channels: { deleteMany: {}, create: after.channels.map((channel) => ({ channel })) },
          regions: { deleteMany: {}, create: regionIds.map((regionId) => ({ regionId })) },
        },
      });
      // Keep quota progress for regions that stay.
      await tx.surveyQuota.deleteMany({ where: { surveyId: id, regionId: { notIn: quotaRegionIds } } });
      for (const q of input.quotas) {
        await tx.surveyQuota.upsert({
          where: { surveyId_regionId: { surveyId: id, regionId: q.regionId } },
          update: { target: q.target },
          create: { surveyId: id, regionId: q.regionId, target: q.target },
        });
      }

      if (draft && draftTree && (retryChanged || consentChanged)) {
        const def = toDefinition(draftTree, survey);
        for (const l of languages) {
          def.texts[l] = {
            ...def.texts[l],
            retry: input.retry?.[l] ?? def.texts[l]?.retry ?? null,
            consent: input.consent ? input.consent[l]?.trim() || null : (def.texts[l]?.consent ?? null),
          };
        }
        await writeVersionContent(tx, draft.id, def, languages);
        await tx.surveyVersion.update({ where: { id: draft.id }, data: { revision: { increment: 1 } } });
      }

      const groups = settingsGroups(Object.keys(changes));
      await logActivity(
        {
          action: "settings_updated",
          module: "surveys",
          subject: { type: "Survey", id, label: `${survey.code} ${survey.title}` },
          description: msg("activity.surveys.settings_updated", { code: survey.code, what: groups }),
          changes,
        },
        { tx, actor },
      );
    },
    { timeout: 30_000 },
  );
  return getSurvey(actor, id);
}

/** "schedule and quotas" from the changed fields. */
function settingsGroups(fields: string[]) {
  const map: Record<string, string> = {
    channels: "channels",
    startAt: "schedule",
    endAt: "schedule",
    regionTarget: "regions",
    regions: "regions",
    quotas: "quotas",
    responseLimit: "limits",
    minCompletionSeconds: "limits",
    allowMultipleAnswers: "limits",
    retry: "messages",
    consent: "web",
    askRegion: "web",
    askCustomerType: "web",
    askPhone: "web",
    showBackButton: "web",
    botCheck: "web",
    abandonAfterHours: "web",
  };
  const names = [...new Set(fields.map((f) => msg(`surveys.settingsGroups.${map[f] ?? f}`)))];
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${msg("surveys.and")} ${names[names.length - 1]}`;
}

/* ------------------------------ definitions ------------------------------ */

const definitionCache = new Map<string, SurveyDefinition>();

/**
 * Loads a version as an engine definition. Published versions never change,
 * so they are cached.
 */
export async function loadDefinition(versionId: string): Promise<SurveyDefinition> {
  const cached = definitionCache.get(versionId);
  if (cached) return cached;
  const version = await loadVersionTree(versionId);
  if (!version) throw new NotFoundError(msg("api.versionNotFound"));
  const survey = await db.survey.findUniqueOrThrow({
    where: { id: version.surveyId },
    select: { defaultLanguage: true, languages: true },
  });
  const def = toDefinition(version, survey);
  if (version.status !== "DRAFT") definitionCache.set(versionId, def);
  return def;
}

/** Surveys the user may copy from (New survey → "Copy an existing survey"). */
export function copyableSurveys(user: CurrentUser) {
  return db.survey.findMany({
    where: surveyScopeWhere(user),
    select: { id: true, code: true, title: true },
    orderBy: { updatedAt: "desc" },
    take: 300,
  });
}
