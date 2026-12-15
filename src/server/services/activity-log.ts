import type { Prisma } from "@/generated/prisma/client";
import type {
  ActivityLogFilter,
  ActivityLogListQuery,
} from "@/lib/validation/activity-log";
import type { Paginated } from "@/lib/validation/common";
import { db, type Tx } from "../db";
import { NotFoundError } from "../errors";
import { getRequestMeta, type RequestMeta } from "../request-context";
import { appendLog } from "../security/log-chain";

/**
 * Activity log service. Append-only: it exposes create and read functions
 * only, and there are no update or delete endpoints.
 */

export interface Actor {
  id: string | null;
  name: string;
}

export interface LogInput {
  action: string;
  module: string;
  subject?: { type: string; id: string; label: string } | null;
  description: string;
  changes?: unknown;
}

export interface LogOptions {
  /** Write inside this transaction so the log rolls back with the change. */
  tx?: Tx;
  /** Who did it. Defaults to the signed-in user. */
  actor?: Actor | null;
  /** IP and user agent. Defaults to the current request's headers. */
  meta?: RequestMeta;
}

const SECRET_KEYS = new Set(["password", "passwordhash", "token", "temporarypassword", "currentpassword", "newpassword", "confirmpassword"]);

/** Removes password, hash and token keys at any depth. */
export function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !SECRET_KEYS.has(key.toLowerCase()))
        .map(([key, v]) => [key, stripSecrets(v)]),
    );
  }
  return value;
}

/** { field: { old, new } } for the fields that changed. */
export function diffFields<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
): Record<string, { old: unknown; new: unknown }> {
  const out: Record<string, { old: unknown; new: unknown }> = {};
  for (const key of Object.keys(after)) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a ?? null) !== JSON.stringify(b ?? null)) {
      out[key] = { old: a ?? null, new: b ?? null };
    }
  }
  return out;
}

export async function logActivity(input: LogInput, options: LogOptions = {}) {
  let actor = options.actor;
  if (actor === undefined) {
    const { getCurrentUser } = await import("../authorize");
    const user = await getCurrentUser().catch(() => null);
    actor = user ? { id: user.id, name: user.name } : null;
  }
  const meta = options.meta ?? (await getRequestMeta());
  const changes = input.changes === undefined || input.changes === null
    ? undefined
    : (stripSecrets(input.changes) as Prisma.InputJsonValue);
  const hasChanges =
    changes !== undefined &&
    !(typeof changes === "object" && changes && Object.keys(changes).length === 0);

  // Phase 7 §8.3: every row joins the hash chain (one at a time, under a short lock).
  return appendLog(
    db,
    {
      userId: actor?.id ?? null,
      userName: (actor?.name ?? "System").slice(0, 120),
      action: input.action,
      module: input.module,
      subjectType: input.subject?.type ?? null,
      subjectId: input.subject?.id ?? null,
      subjectLabel: input.subject?.label?.slice(0, 190) ?? null,
      description: input.description.slice(0, 255),
      changes: hasChanges ? changes : undefined,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    },
    options.tx,
  );
}

/* ------------------------------ reads ------------------------------ */

export function activityLogWhere(filter: ActivityLogFilter): Prisma.ActivityLogWhereInput {
  const where: Prisma.ActivityLogWhereInput = {};
  if (filter.userId) where.userId = filter.userId;
  if (filter.module) where.module = filter.module;
  if (filter.action) where.action = filter.action;
  if (filter.dateFrom || filter.dateTo) {
    where.createdAt = {
      ...(filter.dateFrom ? { gte: filter.dateFrom } : {}),
      ...(filter.dateTo ? { lte: filter.dateTo } : {}),
    };
  }
  if (filter.search) {
    // utf8mb4_unicode_ci makes `contains` case-insensitive on MySQL.
    where.OR = [
      { description: { contains: filter.search } },
      { subjectLabel: { contains: filter.search } },
    ];
  }
  return where;
}

const logSelect = {
  id: true,
  userId: true,
  userName: true,
  action: true,
  module: true,
  subjectType: true,
  subjectId: true,
  subjectLabel: true,
  description: true,
  changes: true,
  ipAddress: true,
  userAgent: true,
  createdAt: true,
  user: { select: { avatarUrl: true } },
} satisfies Prisma.ActivityLogSelect;

export type ActivityLogRow = Prisma.ActivityLogGetPayload<{ select: typeof logSelect }>;

export async function listActivityLogs(
  query: ActivityLogListQuery,
): Promise<Paginated<ActivityLogRow>> {
  const where = activityLogWhere(query);
  const [total, data] = await Promise.all([
    db.activityLog.count({ where }),
    db.activityLog.findMany({
      where,
      select: logSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * query.perPage,
      take: query.perPage,
    }),
  ]);
  return {
    data,
    meta: {
      page: query.page,
      perPage: query.perPage,
      total,
      lastPage: Math.max(1, Math.ceil(total / query.perPage)),
    },
  };
}

export async function getActivityLog(id: string) {
  const row = await db.activityLog.findUnique({ where: { id }, select: logSelect });
  if (!row) throw new NotFoundError();
  return row;
}

export function countActivityLogs(filter: ActivityLogFilter) {
  return db.activityLog.count({ where: activityLogWhere(filter) });
}

/** Streams matching rows in batches, newest first. */
export async function* iterateActivityLogs(filter: ActivityLogFilter, batchSize = 1000) {
  const where = activityLogWhere(filter);
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.activityLog.findMany({
      where,
      select: logSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: batchSize,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < batchSize) return;
    cursor = rows[rows.length - 1].id;
  }
}

/** Distinct users who appear in the log, for the filter dropdown. */
export async function activityLogUsers() {
  const rows = await db.activityLog.findMany({
    where: { userId: { not: null } },
    distinct: ["userId"],
    select: { userId: true, userName: true },
    orderBy: { userName: "asc" },
    take: 500,
  });
  return rows.map((r) => ({ id: r.userId!, name: r.userName }));
}

/** Latest entries made by one user, for the user details page. */
export function recentActivityForUser(userId: string, take = 10) {
  return db.activityLog.findMany({
    where: { userId },
    select: logSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
}

/** Latest entries about one subject (e.g. a survey's overview page). */
export function recentActivityForSubject(subjectType: string, subjectId: string, take = 8) {
  return db.activityLog.findMany({
    where: { subjectType, subjectId },
    select: logSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
  });
}
