import { Prisma } from "@/generated/prisma/client";
import { phoneHash } from "../security/crypto/field-crypto";
import type { ResponseFilter } from "@/lib/validation/response";
import { can, type CurrentUser } from "../authorize";
import { median, percent, type Distribution } from "../analytics/scores";
import { db } from "../db";
import { formatNumber } from "../quality/checks";
import { endOfDay } from "./responses";
import { questionSummary } from "./response-summary";

/**
 * Reports › Response report: every response matching the Responses-page
 * filters (any status), described with charts and tables. `responseSql`
 * is the SQL twin of `responseWhere` in responses.ts (same filters, same
 * survey region scope); a test keeps the two in step.
 */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const LOCAL = 3; // Somaliland time, UTC+3
const DAY = 86_400_000;

/** The Responses-page filter as SQL on `responses r`. */
export function responseSql(actor: CurrentUser, f: ResponseFilter): Prisma.Sql {
  const parts: Prisma.Sql[] = [Prisma.sql`r.deletedAt IS NULL`];
  if (actor.regionScope === "SELECTED") {
    const regions = actor.regionIds.length
      ? Prisma.sql`OR EXISTS (SELECT 1 FROM survey_regions sr WHERE sr.surveyId = s.id AND sr.regionId IN (${Prisma.join(actor.regionIds)}))`
      : Prisma.empty;
    parts.push(Prisma.sql`r.surveyId IN (SELECT s.id FROM surveys s WHERE s.regionTarget = 'ALL' ${regions})`);
  }
  if (!f.includeTest) parts.push(Prisma.sql`r.isTest = FALSE`);
  if (f.surveyId) parts.push(Prisma.sql`r.surveyId = ${f.surveyId}`);
  if (f.status) parts.push(Prisma.sql`r.status = ${f.status}`);
  if (f.quality) parts.push(Prisma.sql`r.qualityStatus = ${f.quality}`);
  if (f.channel) parts.push(Prisma.sql`r.channel = ${f.channel}`);
  if (f.regionId) parts.push(Prisma.sql`r.regionId = ${f.regionId}`);
  if (f.shareLinkId) parts.push(Prisma.sql`r.shareLinkId = ${f.shareLinkId}`);
  if (f.agentId) parts.push(Prisma.sql`r.collectedById = ${f.agentId}`);
  if (f.assignmentId) parts.push(Prisma.sql`r.assignmentId = ${f.assignmentId}`);
  if (f.flag) parts.push(Prisma.sql`EXISTS (SELECT 1 FROM quality_flags qf WHERE qf.responseId = r.id AND qf.code = ${f.flag})`);
  if (f.dateFrom) parts.push(Prisma.sql`r.startedAt >= ${f.dateFrom}`);
  if (f.dateTo) parts.push(Prisma.sql`r.startedAt < ${endOfDay(f.dateTo)}`);
  if (f.search) {
    const number = /^r-?0*(\d+)$/i.exec(f.search) ?? /^0*(\d{1,6})$/.exec(f.search);
    const digits = f.search.replace(/\D/g, "");
    const or: Prisma.Sql[] = [];
    if (number) or.push(Prisma.sql`r.number = ${Number(number[1])}`);
    // Twin of responseWhere: full number by hash, or the last 4 digits.
    if (digits.length >= 7) or.push(Prisma.sql`r.phoneHash = ${phoneHash(f.search)}`);
    else if (digits.length === 4) or.push(Prisma.sql`r.phoneLast4 = ${digits}`);
    parts.push(or.length ? Prisma.sql`(${Prisma.join(or, " OR ")})` : Prisma.sql`FALSE`);
  }
  return Prisma.join(parts, " AND ");
}

const DURATION_BUCKETS = [
  { key: "lt1", max: 60 },
  { key: "1to2", max: 120 },
  { key: "2to5", max: 300 },
  { key: "5to10", max: 600 },
  { key: "10to20", max: 1200 },
  { key: "gt20", max: Infinity },
] as const;

const localDay = (d: Date) => new Date(d.getTime() + LOCAL * 3_600_000).toISOString().slice(0, 10);

/** Started / completed per local day, filled with zeros; weekly when longer than 90 days. */
function fillDays(rows: { day: string; started: number; completed: number }[], from: Date | null, to: Date | null) {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days = rows.map((r) => r.day).sort();
  const first = from ? localDay(from) : days[0];
  const last = to ? localDay(new Date(endOfDay(to).getTime() - 1)) : (days.at(-1) ?? localDay(new Date()));
  if (!first) return { points: [], unit: "day" as const };
  const all: string[] = [];
  for (let d = Date.parse(`${first}T00:00:00Z`); d <= Date.parse(`${last}T00:00:00Z`) && all.length < 1100; d += DAY) all.push(new Date(d).toISOString().slice(0, 10));
  const point = (label: string) => ({ label, started: byDay.get(label)?.started ?? 0, completed: byDay.get(label)?.completed ?? 0 });
  if (all.length <= 90) return { points: all.map(point), unit: "day" as const };
  const weeks = new Map<string, { label: string; started: number; completed: number }>();
  for (const d of all) {
    const date = new Date(`${d}T00:00:00Z`);
    const monday = new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
    const w = weeks.get(monday) ?? { label: monday, started: 0, completed: 0 };
    const p = point(d);
    w.started += p.started;
    w.completed += p.completed;
    weeks.set(monday, w);
  }
  return { points: [...weeks.values()], unit: "week" as const };
}

export async function responseReport(actor: CurrentUser, f: ResponseFilter) {
  const where = responseSql(actor, f);
  // One pass for every breakdown (status, quality, channel, region, customer type, device),
  // one for the time charts (local day × hour), instead of a full scan per chart.
  const [comboRows, regionNames, surveyRows, timeRows, durationRows, flagRows] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT r.status AS st, r.qualityStatus AS q, r.channel AS ch, r.regionId AS rg, r.customerType AS ct, r.deviceType AS dv,
             COUNT(*) AS n, SUM(r.status = 'COMPLETED') AS c
      FROM responses r WHERE ${where} GROUP BY r.status, r.qualityStatus, r.channel, r.regionId, r.customerType, r.deviceType`,
    db.region.findMany({ select: { id: true, name: true } }),
    db.$queryRaw<Row[]>`
      SELECT s.id AS id, s.code AS code, s.title AS title, COUNT(*) AS n, SUM(r.status = 'COMPLETED') AS c, SUM(r.qualityStatus = 'FLAGGED') AS f
      FROM responses r JOIN surveys s ON s.id = r.surveyId WHERE ${where} GROUP BY s.id, s.code, s.title ORDER BY n DESC LIMIT 100`,
    db.$queryRaw<Row[]>`
      SELECT DATE(DATE_ADD(r.startedAt, INTERVAL 3 HOUR)) AS d, HOUR(DATE_ADD(r.startedAt, INTERVAL 3 HOUR)) AS h,
             COUNT(*) AS n, SUM(r.status = 'COMPLETED') AS c
      FROM responses r WHERE ${where} GROUP BY d, h`,
    db.$queryRaw<Row[]>`SELECT r.durationSeconds AS v, COUNT(*) AS n FROM responses r WHERE ${where} AND r.status = 'COMPLETED' AND r.durationSeconds IS NOT NULL GROUP BY r.durationSeconds`,
    db.$queryRaw<Row[]>`SELECT qf.code AS g, COUNT(DISTINCT qf.responseId) AS n FROM quality_flags qf JOIN responses r ON r.id = qf.responseId WHERE ${where} GROUP BY qf.code ORDER BY n DESC`,
  ]);

  /** Rows of one breakdown from the combined pass, largest first (like GROUP BY … ORDER BY n DESC). */
  const regionName = new Map(regionNames.map((r) => [r.id, r.name]));
  const groupBy = (pick: (r: Row) => unknown): Row[] => {
    const acc = new Map<unknown, { g: unknown; n: number; c: number }>();
    for (const r of comboRows) {
      const g = pick(r) ?? null;
      const a = acc.get(g) ?? { g, n: 0, c: 0 };
      a.n += num(r.n);
      a.c += num(r.c);
      acc.set(g, a);
    }
    return [...acc.values()].sort((a, b) => b.n - a.n);
  };
  const statusRows = groupBy((r) => r.st);
  const qualityRows = groupBy((r) => r.q);
  const channelRows = groupBy((r) => r.ch);
  const regionRows = groupBy((r) => (r.rg == null ? null : (regionName.get(String(r.rg)) ?? null)));
  const customerRows = groupBy((r) => r.ct);
  const deviceRows = groupBy((r) => r.dv);

  const dayKey = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
  const dayMap = new Map<string, { started: number; completed: number }>();
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const weekdayCounts = Array.from({ length: 7 }, () => 0);
  for (const r of timeRows) {
    const day = dayKey(r.d);
    const d = dayMap.get(day) ?? { started: 0, completed: 0 };
    d.started += num(r.n);
    d.completed += num(r.c);
    dayMap.set(day, d);
    hourCounts[num(r.h)] += num(r.n);
    // 0 = Monday … 6 = Sunday (MySQL WEEKDAY).
    weekdayCounts[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7] += num(r.n);
  }

  const total = statusRows.reduce((a, r) => a + num(r.n), 0);
  const status = (s: string) => num(statusRows.find((r) => r.g === s)?.n);
  const quality = (s: string) => num(qualityRows.find((r) => r.g === s)?.n);
  const completed = status("COMPLETED");
  const breakdown = (rows: Row[]) => rows.map((r) => ({ key: r.g == null ? null : String(r.g), count: num(r.n), completed: num(r.c), pct: percent(num(r.n), total) }));

  const durations = Object.fromEntries(durationRows.map((r) => [num(r.v), num(r.n)])) as Distribution;
  const durationTotal = durationRows.reduce((a, r) => a + num(r.n), 0);
  const buckets = DURATION_BUCKETS.map((b, i) => {
    const min = i === 0 ? 0 : DURATION_BUCKETS[i - 1].max;
    const count = durationRows.filter((r) => num(r.v) >= min && num(r.v) < b.max).reduce((a, r) => a + num(r.n), 0);
    return { key: b.key, count, pct: percent(count, durationTotal) };
  });
  const avgSeconds = durationTotal ? Math.round(durationRows.reduce((a, r) => a + num(r.v) * num(r.n), 0) / durationTotal) : null;

  const days = fillDays(
    [...dayMap].map(([day, v]) => ({ day, ...v })),
    f.dateFrom ?? null,
    f.dateTo ?? null,
  );

  // The latest responses, for people who may open them.
  const recent = can(actor, "responses.view")
    ? await db.$queryRaw<Row[]>`
        SELECT r.id, r.number, r.status, r.qualityStatus, r.channel, r.startedAt, r.durationSeconds, s.code AS survey, rg.name AS region
        FROM responses r JOIN surveys s ON s.id = r.surveyId LEFT JOIN regions rg ON rg.id = r.regionId
        WHERE ${where} ORDER BY r.startedAt DESC LIMIT 20`
    : null;

  // One survey chosen: a Google Forms–style card per question.
  const questions = f.surveyId ? await questionSummary(actor, f.surveyId, where) : null;

  return {
    questions,
    kpis: {
      total,
      completed,
      inProgress: status("IN_PROGRESS"),
      abandoned: status("ABANDONED"),
      screenedOut: status("SCREENED_OUT"),
      completionRate: percent(completed, total),
      flagged: quality("FLAGGED"),
      rejected: quality("REJECTED"),
      medianSeconds: median(durations),
      avgSeconds,
    },
    overTime: days.points,
    overTimeUnit: days.unit,
    byStatus: breakdown(statusRows),
    byQuality: breakdown(qualityRows),
    byChannel: breakdown(channelRows),
    byRegion: breakdown(regionRows),
    byCustomerType: breakdown(customerRows),
    byDevice: breakdown(deviceRows),
    bySurvey: surveyRows.map((r) => ({ id: String(r.id), code: String(r.code), title: String(r.title), count: num(r.n), completed: num(r.c), flagged: num(r.f), completionRate: percent(num(r.c), num(r.n)) })),
    byHour: hourCounts.map((count, hour) => ({ hour, count })),
    byWeekday: weekdayCounts.map((count, weekday) => ({ weekday, count })),
    durations: buckets,
    flags: flagRows.map((r) => ({ code: String(r.g), count: num(r.n), pct: percent(num(r.n), total) })),
    recent: recent?.map((r) => ({
      id: String(r.id),
      ref: formatNumber(num(r.number)),
      survey: String(r.survey),
      status: String(r.status),
      quality: String(r.qualityStatus),
      channel: String(r.channel),
      region: r.region == null ? null : String(r.region),
      startedAt: r.startedAt instanceof Date ? r.startedAt.toISOString() : String(r.startedAt),
      durationSeconds: r.durationSeconds == null ? null : num(r.durationSeconds),
    })) ?? null,
  };
}

export type ResponseReport = Awaited<ReturnType<typeof responseReport>>;
