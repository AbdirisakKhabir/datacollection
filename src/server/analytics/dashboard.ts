import { Prisma } from "@/generated/prisma/client";
import type { SeriesPoint } from "@/lib/analytics-types";
import type { DashboardQuery } from "@/lib/validation/analytics";
import { db } from "../db";
import { loadDefinition, surveyScopeWhere } from "../services/surveys";
import { byRegion, bySource, overTime } from "./aggregate";
import { cached, TTL_LIVE } from "./cache";
import { countedSql, scopeKey, scopeSql, type Scope } from "./countable";
import { customRange, previousPeriod, relativeRange, type Range } from "./dates";
import { median, nps, percent, type Distribution } from "./scores";

/**
 * The main dashboard (spec §4): live numbers across all surveys in the
 * user's region scope. Read-only, cached for a minute.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

export function dashboardRange(q: DashboardQuery, now = new Date()): Range {
  return q.range === "custom" ? customRange(q.from, q.to) : relativeRange(q.range, now);
}

/** Counted responses of the dashboard filters, dated by completion. */
function countedWhere(scope: Scope, q: DashboardQuery, range: Range | null) {
  const parts = [countedSql(scope)];
  if (q.categoryId) parts.push(Prisma.sql`r.surveyId IN (SELECT s.id FROM surveys s WHERE s.categoryId = ${q.categoryId})`);
  if (q.regionId) parts.push(Prisma.sql`r.regionId = ${q.regionId}`);
  if (range?.from) parts.push(Prisma.sql`r.completedAt >= ${range.from}`);
  if (range?.to) parts.push(Prisma.sql`r.completedAt < ${range.to}`);
  return Prisma.join(parts, " AND ");
}

function startedWhere(scope: Scope, q: DashboardQuery, range: Range) {
  const parts = [Prisma.sql`r.isTest = FALSE AND r.deletedAt IS NULL AND ${scopeSql(scope)}`];
  if (q.categoryId) parts.push(Prisma.sql`r.surveyId IN (SELECT s.id FROM surveys s WHERE s.categoryId = ${q.categoryId})`);
  if (q.regionId) parts.push(Prisma.sql`r.regionId = ${q.regionId}`);
  if (range.from) parts.push(Prisma.sql`r.startedAt >= ${range.from}`);
  if (range.to) parts.push(Prisma.sql`r.startedAt < ${range.to}`);
  return Prisma.join(parts, " AND ");
}

async function periodNumbers(scope: Scope, q: DashboardQuery, range: Range) {
  const where = countedWhere(scope, q, range);
  const [done, started, durations] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT COUNT(*) AS n FROM responses r WHERE ${where}`,
    db.$queryRaw<Row[]>`SELECT COUNT(*) AS n FROM responses r WHERE ${startedWhere(scope, q, range)}`,
    db.$queryRaw<Row[]>`SELECT r.durationSeconds AS v, COUNT(*) AS n FROM responses r WHERE ${where} AND r.durationSeconds IS NOT NULL GROUP BY r.durationSeconds`,
  ]);
  const completed = num(done[0]?.n);
  const startedCount = num(started[0]?.n);
  return {
    completed,
    started: startedCount,
    completionRate: percent(completed, startedCount),
    medianSeconds: median(Object.fromEntries(durations.map((r) => [num(r.v), num(r.n)])) as Distribution),
  };
}

function surveyWhere(scope: Scope, q: DashboardQuery): Prisma.SurveyWhereInput {
  return { AND: [surveyScopeWhere(scope), q.categoryId ? { categoryId: q.categoryId } : {}] };
}

const change = (now: number | null, before: number | null) => (now == null || before == null || before === 0 ? null : Math.round(((now - before) / before) * 100));

export async function dashboardOverview(scope: Scope, q: DashboardQuery, now = new Date()) {
  return cached(`dash|overview|${scopeKey(scope)}|${JSON.stringify(q)}`, TTL_LIVE, async () => {
    const range = dashboardRange(q, now);
    const prev = previousPeriod(range);
    const [current, before, live, flagged] = await Promise.all([
      periodNumbers(scope, q, range),
      prev ? periodNumbers(scope, q, prev) : Promise.resolve(null),
      db.survey.count({ where: { AND: [surveyWhere(scope, q), { status: "LIVE" }] } }),
      db.$queryRaw<Row[]>`SELECT COUNT(*) AS n FROM responses r WHERE ${countedWhere(scope, q, null)} AND r.qualityStatus = 'FLAGGED'`,
    ]);
    return {
      liveSurveys: live,
      completed: current.completed,
      completedChange: change(current.completed, before?.completed ?? null),
      completionRate: current.completionRate,
      /** Difference in points. */
      completionRateChange: current.completionRate != null && before?.completionRate != null ? Math.round((current.completionRate - before.completionRate) * 10) / 10 : null,
      medianSeconds: current.medianSeconds,
      medianChange: change(current.medianSeconds, before?.medianSeconds ?? null),
      flagged: num(flagged[0]?.n),
      days: prev ? Math.round((range.to!.getTime() - range.from!.getTime()) / 86_400_000) : null,
    };
  });
}

export async function dashboardCharts(scope: Scope, q: DashboardQuery, now = new Date()) {
  return cached(`dash|charts|${scopeKey(scope)}|${JSON.stringify(q)}`, TTL_LIVE, async () => {
    const range = dashboardRange(q, now);
    const where = countedWhere(scope, q, range);
    const [time, regions, sources] = await Promise.all([overTime(where, range.from, range.to), byRegion(where), bySource(where)]);
    return { overTime: time.points, overTimeUnit: time.unit, byRegion: regions, bySource: sources } satisfies {
      overTime: SeriesPoint[];
      overTimeUnit: "day" | "week";
      byRegion: SeriesPoint[];
      bySource: SeriesPoint[];
    };
  });
}

/** Live surveys (with NPS) and the last five closed ones. Counts are all-time, in scope. */
export async function dashboardSurveys(scope: Scope, q: DashboardQuery) {
  return cached(`dash|surveys|${scopeKey(scope)}|${q.categoryId ?? ""}|${q.regionId ?? ""}`, TTL_LIVE, async () => {
    const [live, closed] = await Promise.all([
      db.survey.findMany({
        where: { AND: [surveyWhere(scope, q), { status: "LIVE" }] },
        select: { id: true, code: true, title: true, responseLimit: true, endAt: true, currentVersionId: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.survey.findMany({
        where: { AND: [surveyWhere(scope, q), { status: "CLOSED" }] },
        select: { id: true, code: true, title: true, endAt: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
        take: 5,
      }),
    ]);
    const ids = [...live, ...closed].map((s) => s.id);
    if (!ids.length) return { live: [], closed: [] };
    const filters = countedWhere(scope, { ...q, range: "last30" }, null);
    const [completed, started, npsRows] = await Promise.all([
      db.$queryRaw<Row[]>`SELECT r.surveyId AS s, COUNT(*) AS n FROM responses r WHERE r.surveyId IN (${Prisma.join(ids)}) AND ${filters} GROUP BY r.surveyId`,
      db.$queryRaw<Row[]>`
        SELECT r.surveyId AS s, COUNT(*) AS n FROM responses r
        WHERE r.surveyId IN (${Prisma.join(ids)}) AND r.isTest = FALSE AND r.deletedAt IS NULL AND ${scopeSql(scope)}
        ${q.regionId ? Prisma.sql`AND r.regionId = ${q.regionId}` : Prisma.empty}
        GROUP BY r.surveyId`,
      // NPS of each live survey's first NPS question (from its cached definition).
      Promise.all(
        live.map(async (sv) => {
          const def = sv.currentVersionId ? await loadDefinition(sv.currentVersionId) : null;
          const key = def?.questions.find((x) => x.type === "NPS")?.key;
          if (!key) return [] as Row[];
          return db.$queryRaw<Row[]>`
            SELECT ${sv.id} AS s, a.valueNumber AS v, COUNT(*) AS n
            FROM responses r STRAIGHT_JOIN answers a ON a.responseId = r.id AND a.questionKey = ${key}
            WHERE r.surveyId = ${sv.id} AND a.valueNumber IS NOT NULL AND ${filters}
            GROUP BY a.valueNumber`;
        }),
      ).then((rows) => rows.flat()),
    ]);
    const done = new Map(completed.map((r) => [String(r.s), num(r.n)]));
    const begun = new Map(started.map((r) => [String(r.s), num(r.n)]));
    const npsDist = new Map<string, Distribution>();
    for (const r of npsRows) {
      const d = npsDist.get(String(r.s)) ?? {};
      d[num(r.v)] = num(r.n);
      npsDist.set(String(r.s), d);
    }
    return {
      live: live.map((s) => ({
        id: s.id,
        code: s.code,
        title: s.title,
        completed: done.get(s.id) ?? 0,
        target: s.responseLimit,
        completionRate: percent(done.get(s.id) ?? 0, begun.get(s.id) ?? 0),
        nps: npsDist.has(s.id) ? (nps(npsDist.get(s.id)!)?.score ?? null) : null,
        npsN: Object.values(npsDist.get(s.id) ?? {}).reduce((a, b) => a + b, 0),
        endAt: s.endAt,
      })),
      closed: closed.map((s) => ({ id: s.id, code: s.code, title: s.title, completed: done.get(s.id) ?? 0, closedAt: s.endAt ?? s.updatedAt })),
    };
  });
}
