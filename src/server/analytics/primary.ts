import { Prisma } from "@/generated/prisma/client";
import type { SeriesPoint } from "@/lib/analytics-types";
import type { PrimaryAnalysisQuery } from "@/lib/validation/analytics";
import { db } from "../db";
import { overTime } from "./aggregate";
import { cached, TTL_LIVE } from "./cache";
import { countedSql, scopeKey, scopeSql, type Scope } from "./countable";
import { customRange, relativeRange, type Range } from "./dates";
import { median, percent, type Distribution } from "./scores";

/**
 * Primary analysis report: what was collected across all surveys in the
 * user's region scope, with filters. Read-only, cached for a minute.
 * "Collected" = every non-test, non-deleted response started in the period;
 * "completed" uses the one counting rule (countedSql), dated by completion.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

export function primaryRange(q: PrimaryAnalysisQuery, now = new Date()): Range {
  return q.range === "custom" ? customRange(q.from, q.to) : relativeRange(q.range, now);
}

/** Filters shared by both bases (survey, category, region, channel, agent). */
function common(q: PrimaryAnalysisQuery): Prisma.Sql[] {
  const parts: Prisma.Sql[] = [];
  if (q.surveyId) parts.push(Prisma.sql`r.surveyId = ${q.surveyId}`);
  if (q.categoryId) parts.push(Prisma.sql`r.surveyId IN (SELECT s.id FROM surveys s WHERE s.categoryId = ${q.categoryId})`);
  if (q.regionId) parts.push(Prisma.sql`r.regionId = ${q.regionId}`);
  if (q.channel) parts.push(Prisma.sql`r.channel = ${q.channel}`);
  if (q.agentId) parts.push(Prisma.sql`r.collectedById = ${q.agentId}`);
  return parts;
}

/** Counted (completed) responses, dated by completion. */
function countedWhere(scope: Scope, q: PrimaryAnalysisQuery, range: Range) {
  const parts = [countedSql(scope), ...common(q)];
  if (q.quality === "excludeFlagged") parts.push(Prisma.sql`r.qualityStatus <> 'FLAGGED'`);
  if (range.from) parts.push(Prisma.sql`r.completedAt >= ${range.from}`);
  if (range.to) parts.push(Prisma.sql`r.completedAt < ${range.to}`);
  return Prisma.join(parts, " AND ");
}

/** Everything collected (any status), dated by start. */
function collectedWhere(scope: Scope, q: PrimaryAnalysisQuery, range: Range) {
  const parts = [Prisma.sql`r.isTest = FALSE AND r.deletedAt IS NULL AND ${scopeSql(scope)}`, ...common(q)];
  if (range.from) parts.push(Prisma.sql`r.startedAt >= ${range.from}`);
  if (range.to) parts.push(Prisma.sql`r.startedAt < ${range.to}`);
  return Prisma.join(parts, " AND ");
}

export interface PrimaryAnalysis {
  range: { from: string | null; to: string | null };
  kpis: {
    collected: number;
    completed: number;
    completionRate: number | null;
    inProgress: number;
    abandoned: number;
    refused: number;
    flagged: number;
    rejected: number;
    medianSeconds: number | null;
    surveys: number;
    agents: number;
  };
  overTime: SeriesPoint[];
  overTimeUnit: "day" | "week";
  byStatus: { status: string; count: number }[];
  byQuality: { status: string; count: number }[];
  byChannel: { channel: string; count: number; pct: number | null }[];
  byRegion: { regionId: string | null; region: string | null; count: number; pct: number | null }[];
  bySurvey: { id: string; code: string; title: string; status: string; collected: number; completed: number; completionRate: number | null; flagged: number; avgSeconds: number | null; lastAt: string | null }[];
  byAgent: { id: string; name: string; completed: number; refused: number; flagged: number; avgSeconds: number | null }[];
}

export async function primaryAnalysis(scope: Scope, q: PrimaryAnalysisQuery, now = new Date()): Promise<PrimaryAnalysis> {
  return cached(`primary|${scopeKey(scope)}|${JSON.stringify(q)}`, TTL_LIVE, async () => {
    const range = primaryRange(q, now);
    const counted = countedWhere(scope, q, range);
    const collected = collectedWhere(scope, q, range);
    const [time, statusRows, qualityRows, durations, channelRows, regionRows, surveyCounted, surveyCollected, agentRows, distinct] = await Promise.all([
      overTime(counted, range.from, range.to),
      db.$queryRaw<Row[]>`SELECT r.status AS s, COUNT(*) AS n FROM responses r WHERE ${collected} GROUP BY r.status`,
      db.$queryRaw<Row[]>`SELECT r.qualityStatus AS s, COUNT(*) AS n FROM responses r WHERE ${collected} AND r.status = 'COMPLETED' GROUP BY r.qualityStatus`,
      db.$queryRaw<Row[]>`SELECT r.durationSeconds AS v, COUNT(*) AS n FROM responses r WHERE ${counted} AND r.durationSeconds IS NOT NULL GROUP BY r.durationSeconds`,
      db.$queryRaw<Row[]>`SELECT r.channel AS c, COUNT(*) AS n FROM responses r WHERE ${counted} GROUP BY r.channel ORDER BY n DESC`,
      db.$queryRaw<Row[]>`SELECT r.regionId AS id, rg.name AS g, COUNT(*) AS n FROM responses r LEFT JOIN regions rg ON rg.id = r.regionId WHERE ${counted} GROUP BY r.regionId, rg.name ORDER BY n DESC`,
      db.$queryRaw<Row[]>`
        SELECT r.surveyId AS id, COUNT(*) AS n, AVG(r.durationSeconds) AS avg, SUM(r.qualityStatus = 'FLAGGED') AS f, MAX(r.completedAt) AS last
        FROM responses r WHERE ${counted} GROUP BY r.surveyId`,
      db.$queryRaw<Row[]>`SELECT r.surveyId AS id, COUNT(*) AS n FROM responses r WHERE ${collected} GROUP BY r.surveyId`,
      db.$queryRaw<Row[]>`
        SELECT r.collectedById AS id, u.name AS name,
          SUM(r.status = 'COMPLETED' AND r.qualityStatus <> 'REJECTED') AS done,
          SUM(r.status = 'SCREENED_OUT') AS refused,
          SUM(r.qualityStatus = 'FLAGGED') AS flagged,
          AVG(CASE WHEN r.status = 'COMPLETED' THEN r.durationSeconds END) AS avg
        FROM responses r JOIN users u ON u.id = r.collectedById
        WHERE ${collected} AND r.collectedById IS NOT NULL
        GROUP BY r.collectedById, u.name ORDER BY done DESC LIMIT 200`,
      db.$queryRaw<Row[]>`SELECT COUNT(DISTINCT r.surveyId) AS s, COUNT(DISTINCT r.collectedById) AS a FROM responses r WHERE ${counted}`,
    ]);

    const byStatus = statusRows.map((r) => ({ status: String(r.s), count: num(r.n) }));
    const statusCount = (s: string) => byStatus.find((x) => x.status === s)?.count ?? 0;
    const byQuality = qualityRows.map((r) => ({ status: String(r.s), count: num(r.n) }));
    const completed = channelRows.reduce((a, r) => a + num(r.n), 0);
    const collectedTotal = byStatus.reduce((a, r) => a + r.count, 0);

    const surveyIds = [...new Set([...surveyCollected.map((r) => String(r.id)), ...surveyCounted.map((r) => String(r.id))])];
    const surveys = surveyIds.length
      ? await db.survey.findMany({ where: { id: { in: surveyIds } }, select: { id: true, code: true, title: true, status: true } })
      : [];
    const doneBy = new Map(surveyCounted.map((r) => [String(r.id), r]));
    const startedBy = new Map(surveyCollected.map((r) => [String(r.id), num(r.n)]));
    const avg = (v: unknown) => (v == null ? null : Math.round(Number(v)));
    const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);

    return {
      range: { from: range.from?.toISOString() ?? null, to: range.to?.toISOString() ?? null },
      kpis: {
        collected: collectedTotal,
        completed,
        completionRate: percent(statusCount("COMPLETED"), collectedTotal),
        inProgress: statusCount("IN_PROGRESS"),
        abandoned: statusCount("ABANDONED"),
        refused: statusCount("SCREENED_OUT"),
        flagged: byQuality.find((x) => x.status === "FLAGGED")?.count ?? 0,
        rejected: byQuality.find((x) => x.status === "REJECTED")?.count ?? 0,
        medianSeconds: median(Object.fromEntries(durations.map((r) => [num(r.v), num(r.n)])) as Distribution),
        surveys: num(distinct[0]?.s),
        agents: num(distinct[0]?.a),
      },
      overTime: time.points,
      overTimeUnit: time.unit,
      byStatus,
      byQuality,
      byChannel: channelRows.map((r) => ({ channel: String(r.c), count: num(r.n), pct: percent(num(r.n), completed) })),
      byRegion: regionRows.map((r) => ({ regionId: r.id == null ? null : String(r.id), region: r.g == null ? null : String(r.g), count: num(r.n), pct: percent(num(r.n), completed) })),
      bySurvey: surveys
        .map((s) => {
          const d = doneBy.get(s.id);
          const done = num(d?.n);
          const started = startedBy.get(s.id) ?? 0;
          return { id: s.id, code: s.code, title: s.title, status: s.status, collected: started, completed: done, completionRate: percent(done, started), flagged: num(d?.f), avgSeconds: avg(d?.avg), lastAt: iso(d?.last) };
        })
        .sort((a, b) => b.completed - a.completed || b.collected - a.collected),
      byAgent: agentRows.map((r) => ({ id: String(r.id), name: String(r.name), completed: num(r.done), refused: num(r.refused), flagged: num(r.flagged), avgSeconds: avg(r.avg) })),
    };
  });
}
