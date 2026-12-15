import { customAlphabet } from "nanoid";
import type { ShareSource } from "@/generated/prisma/client";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ConflictError, NotFoundError, ValidationError } from "../errors";
import { msg } from "../messages";
import { logActivity } from "./activity-log";
import { findSurveyForUser } from "./surveys";

/** 7 characters from a–z, A–Z, 0–9 (spec §5.4). */
const makeToken = customAlphabet("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", 7);

export function publicSurveyUrl(token: string) {
  const base = (process.env.PUBLIC_SURVEY_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${base}/s/${token}`;
}

async function uniqueToken() {
  for (let i = 0; i < 10; i++) {
    const token = makeToken();
    if (!(await db.shareLink.findUnique({ where: { token }, select: { id: true } }))) return token;
  }
  throw new Error("Could not create a unique link token");
}

const linkSelect = {
  id: true,
  surveyId: true,
  token: true,
  name: true,
  source: true,
  presetRegion: { select: { id: true, name: true, code: true } },
  isActive: true,
  expiresAt: true,
  visits: true,
  starts: true,
  completes: true,
  createdBy: { select: { id: true, name: true } },
  createdAt: true,
} as const;

type LinkRow = Awaited<ReturnType<typeof db.shareLink.findFirstOrThrow<{ select: typeof linkSelect }>>>;

/**
 * Responses per link, counted for these links only. (A Prisma `_count` here
 * would count every response in the database on each call.)
 */
async function responseCounts(ids: string[], client: Pick<typeof db, "response"> = db) {
  if (!ids.length) return new Map<string, number>();
  const rows = await client.response.groupBy({ by: ["shareLinkId"], where: { shareLinkId: { in: ids } }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.shareLinkId!, r._count._all]));
}

async function view(l: LinkRow, client: Pick<typeof db, "response"> = db) {
  return toView(l, (await responseCounts([l.id], client)).get(l.id) ?? 0);
}

function toView(l: LinkRow, responsesCount: number) {
  const expired = Boolean(l.expiresAt && l.expiresAt <= new Date());
  return {
    id: l.id,
    surveyId: l.surveyId,
    token: l.token,
    url: publicSurveyUrl(l.token),
    name: l.name,
    source: l.source,
    presetRegion: l.presetRegion,
    isActive: l.isActive,
    expiresAt: l.expiresAt,
    status: !l.isActive ? ("OFF" as const) : expired ? ("EXPIRED" as const) : ("ACTIVE" as const),
    visits: l.visits,
    starts: l.starts,
    completes: l.completes,
    completionRate: l.starts ? Math.round((l.completes / l.starts) * 1000) / 10 : 0,
    responsesCount,
    createdBy: l.createdBy,
    createdAt: l.createdAt,
  };
}

export type ShareLinkView = ReturnType<typeof toView>;

/** The survey's DEFAULT link, created the first time it's needed (first publish). */
export async function ensureDefaultLink(surveyId: string, createdById: string) {
  const existing = await db.shareLink.findFirst({ where: { surveyId, source: "DEFAULT" }, select: linkSelect });
  if (existing) return view(existing);
  const link = await db.shareLink.create({
    data: { surveyId, token: await uniqueToken(), name: msg("shareLinks.defaultName"), source: "DEFAULT", createdById },
    select: linkSelect,
  });
  return toView(link, 0);
}

export async function listShareLinks(actor: CurrentUser, surveyId: string) {
  await findSurveyForUser(actor, surveyId);
  const rows = await db.shareLink.findMany({
    where: { surveyId },
    select: linkSelect,
    orderBy: [{ source: "asc" }, { createdAt: "asc" }],
  });
  // DEFAULT first, then the rest in creation order.
  const counts = await responseCounts(rows.map((r) => r.id));
  return rows.map((r) => toView(r, counts.get(r.id) ?? 0)).sort((a, b) => Number(b.source === "DEFAULT") - Number(a.source === "DEFAULT"));
}

export interface ShareLinkInput {
  name: string;
  source: ShareSource;
  presetRegionId?: string | null;
  expiresAt?: Date | null;
  isActive?: boolean;
}

async function checkRegion(regionId: string | null | undefined) {
  if (regionId && !(await db.region.findUnique({ where: { id: regionId }, select: { id: true } }))) {
    throw new ValidationError({ presetRegionId: [msg("api.regionNotFound")] });
  }
}

export async function createShareLink(actor: CurrentUser, surveyId: string, input: ShareLinkInput) {
  const survey = await findSurveyForUser(actor, surveyId);
  await checkRegion(input.presetRegionId);
  return db.$transaction(async (tx) => {
    const link = await tx.shareLink.create({
      data: {
        surveyId,
        token: await uniqueToken(),
        name: input.name,
        source: input.source,
        presetRegionId: input.presetRegionId ?? null,
        expiresAt: input.expiresAt ?? null,
        createdById: actor.id,
      },
      select: linkSelect,
    });
    await logActivity(
      {
        action: "link_created",
        module: "distributions",
        subject: { type: "ShareLink", id: link.id, label: link.name },
        description: msg("activity.distributions.link_created", { name: link.name, code: survey.code }),
        changes: { name: { old: null, new: link.name }, source: { old: null, new: link.source } },
      },
      { tx, actor },
    );
    return toView(link, 0);
  });
}

async function findLinkForUser(actor: CurrentUser, id: string) {
  const link = await db.shareLink.findUnique({ where: { id }, select: linkSelect });
  if (!link) throw new NotFoundError(msg("api.shareLinkNotFound"));
  await findSurveyForUser(actor, link.surveyId);
  return link;
}

export async function getShareLink(actor: CurrentUser, id: string) {
  return view(await findLinkForUser(actor, id));
}

export async function updateShareLink(actor: CurrentUser, id: string, input: Partial<ShareLinkInput>) {
  const link = await findLinkForUser(actor, id);
  await checkRegion(input.presetRegionId);
  return db.$transaction(async (tx) => {
    const updated = await tx.shareLink.update({
      where: { id },
      data: {
        name: input.name ?? link.name,
        source: link.source === "DEFAULT" ? "DEFAULT" : (input.source ?? link.source),
        presetRegionId: input.presetRegionId === undefined ? link.presetRegion?.id : input.presetRegionId,
        expiresAt: input.expiresAt === undefined ? link.expiresAt : input.expiresAt,
        isActive: input.isActive ?? link.isActive,
      },
      select: linkSelect,
    });
    const toggled = input.isActive !== undefined && input.isActive !== link.isActive;
    await logActivity(
      {
        action: "link_updated",
        module: "distributions",
        subject: { type: "ShareLink", id, label: updated.name },
        description: toggled
          ? msg(updated.isActive ? "activity.distributions.link_on" : "activity.distributions.link_off", { name: updated.name })
          : msg("activity.distributions.link_updated", { name: updated.name }),
        changes: {
          ...(updated.name !== link.name ? { name: { old: link.name, new: updated.name } } : {}),
          ...(toggled ? { isActive: { old: link.isActive, new: updated.isActive } } : {}),
        },
      },
      { tx, actor },
    );
    return view(updated, tx);
  });
}

/** A link that brought responses can only be switched off (spec §5.4). */
export async function deleteShareLink(actor: CurrentUser, id: string) {
  const link = await findLinkForUser(actor, id);
  if ((await db.response.count({ where: { shareLinkId: id } })) > 0) throw new ConflictError(msg("api.shareLinkHasResponses"));
  if (link.source === "DEFAULT") throw new ConflictError(msg("api.shareLinkDefault"));
  await db.$transaction(async (tx) => {
    await tx.shareLinkVisit.deleteMany({ where: { shareLinkId: id } });
    await tx.shareLink.delete({ where: { id } });
    await logActivity(
      {
        action: "link_deleted",
        module: "distributions",
        subject: { type: "ShareLink", id, label: link.name },
        description: msg("activity.distributions.link_deleted", { name: link.name }),
      },
      { tx, actor },
    );
  });
}

/** Counts a visit once per device per link per day. */
export async function recordVisit(shareLinkId: string, deviceId: string, now = new Date()) {
  const day = new Date(now.toISOString().slice(0, 10));
  const created = await db.shareLinkVisit.createMany({ data: [{ shareLinkId, deviceId, day }], skipDuplicates: true });
  if (created.count > 0) await db.shareLink.update({ where: { id: shareLinkId }, data: { visits: { increment: 1 } } });
}
