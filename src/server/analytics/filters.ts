import { Prisma } from "@/generated/prisma/client";
import type { AnalyticsFilter } from "@/lib/validation/analytics";
import { countedSql, scopeSql, type Scope } from "./countable";
import { customRange, relativeRange, type Range } from "./dates";

/** The date window of a filter: relative wins over fixed dates. */
export function filterRange(f: Pick<AnalyticsFilter, "relativeRange" | "dateFrom" | "dateTo">, now = new Date()): Range {
  if (f.relativeRange) return relativeRange(f.relativeRange, now);
  return customRange(f.dateFrom, f.dateTo);
}

export interface WhereOptions {
  surveyId?: string;
  /** Include IN_PROGRESS / ABANDONED (question charts only). */
  partial?: boolean;
  /** Override the filter's date window. */
  range?: Range;
  now?: Date;
  /** Every non-test, non-deleted response in scope ("started"), dated by start. */
  anyStatus?: boolean;
}

/**
 * The SQL condition on `responses r` for a scope + filter. Every value is a
 * bound parameter (Prisma.sql), never string-built.
 */
export function responseSql(scope: Scope, f: AnalyticsFilter, o: WhereOptions = {}): Prisma.Sql {
  const parts: Prisma.Sql[] = [
    o.anyStatus
      ? Prisma.sql`r.isTest = FALSE AND r.deletedAt IS NULL AND ${scopeSql(scope)}`
      : countedSql(scope, { partial: o.partial && f.includePartial }),
  ];
  if (o.surveyId) parts.push(Prisma.sql`r.surveyId = ${o.surveyId}`);
  const range = o.range ?? filterRange(f, o.now);
  // Completed responses are dated by completion, others by start / last activity.
  const at = o.anyStatus ? Prisma.sql`r.startedAt` : Prisma.sql`COALESCE(r.completedAt, r.lastActivityAt)`;
  if (range.from) parts.push(Prisma.sql`${at} >= ${range.from}`);
  if (range.to) parts.push(Prisma.sql`${at} < ${range.to}`);
  if (f.regionIds.length) parts.push(Prisma.sql`r.regionId IN (${Prisma.join(f.regionIds)})`);
  if (f.customerType) parts.push(Prisma.sql`r.customerType = ${f.customerType}`);
  if (f.language) parts.push(Prisma.sql`r.language = ${f.language}`);
  if (f.shareLinkIds.length) parts.push(Prisma.sql`r.shareLinkId IN (${Prisma.join(f.shareLinkIds)})`);
  if (f.sources.length) {
    parts.push(Prisma.sql`r.shareLinkId IN (SELECT sl.id FROM share_links sl WHERE sl.source IN (${Prisma.join(f.sources)}))`);
  }
  if (f.channels.length) parts.push(Prisma.sql`r.channel IN (${Prisma.join(f.channels)})`);
  if (f.agentIds.length) parts.push(Prisma.sql`r.collectedById IN (${Prisma.join(f.agentIds)})`);
  if (f.versionIds.length) parts.push(Prisma.sql`r.versionId IN (${Prisma.join(f.versionIds)})`);
  if (f.excludeFlagged) parts.push(Prisma.sql`r.qualityStatus <> 'FLAGGED'`);
  return Prisma.join(parts, " AND ");
}

/** A stable cache key for a filter. */
export function filterKey(f: AnalyticsFilter) {
  return JSON.stringify(f, (_k, v) => (v instanceof Date ? v.toISOString() : v));
}
