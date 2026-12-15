import { Prisma } from "@/generated/prisma/client";

/**
 * Which responses count (spec §3) — the ONE definition used by the
 * dashboard, results, reports and exports:
 * COMPLETED, not REJECTED, not a test, not deleted, inside the region scope.
 */

export interface Scope {
  regionScope: "ALL" | "SELECTED";
  regionIds: string[];
}

export const ALL_SCOPE: Scope = { regionScope: "ALL", regionIds: [] };

export function scopeOf(user: Scope): Scope {
  return { regionScope: user.regionScope, regionIds: [...user.regionIds] };
}

/** A stable string for cache keys. */
export function scopeKey(scope: Scope) {
  return scope.regionScope === "ALL" ? "all" : [...scope.regionIds].sort().join(",");
}

/** Region scope on a responses alias. A scoped user never sees responses without a region. */
export function scopeSql(scope: Scope, r = Prisma.raw("r")): Prisma.Sql {
  if (scope.regionScope === "ALL") return Prisma.sql`TRUE`;
  if (!scope.regionIds.length) return Prisma.sql`FALSE`;
  return Prisma.sql`${r}.regionId IN (${Prisma.join(scope.regionIds)})`;
}

/**
 * Counted responses. With `partial`, IN_PROGRESS and ABANDONED responses are
 * included too (only for question charts, never for KPIs or scores).
 */
export function countedSql(scope: Scope, options: { partial?: boolean; alias?: string } = {}): Prisma.Sql {
  const r = Prisma.raw(options.alias ?? "r");
  const status = options.partial
    ? Prisma.sql`${r}.status IN ('COMPLETED', 'IN_PROGRESS', 'ABANDONED')`
    : Prisma.sql`${r}.status = 'COMPLETED'`;
  return Prisma.sql`${status} AND ${r}.qualityStatus <> 'REJECTED' AND ${r}.isTest = FALSE AND ${r}.deletedAt IS NULL AND ${scopeSql(scope, r)}`;
}

/** The same rule as a Prisma where clause. */
export function countedWhere(scope: Scope): Prisma.ResponseWhereInput {
  return {
    status: "COMPLETED",
    qualityStatus: { not: "REJECTED" },
    isTest: false,
    deletedAt: null,
    ...(scope.regionScope === "SELECTED" ? { regionId: { in: scope.regionIds } } : {}),
  };
}
