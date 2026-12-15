import { Prisma } from "@/generated/prisma/client";
import { TEXT_RESULT_TYPES, type QuestionResult, type SeriesPoint, type SummaryResult } from "@/lib/analytics-types";
import type { AnalyticsFilter } from "@/lib/validation/analytics";
import { db } from "../db";
import { getSetting } from "../settings";
import { msg } from "../messages";
import { gridCell, scaleRange, stripFormatting, yesNoLabels, type QuestionDef, type SurveyDefinition } from "../survey-engine";
import { cached, TTL_LIVE } from "./cache";
import { scopeKey, type Scope } from "./countable";
import { localDay } from "./dates";
import { filterKey, filterRange, responseSql } from "./filters";
import { keyFindings, type GroupScore } from "./findings";
import type { MergedQuestion } from "./questions";
import { average, csat, histogram, median, nps, percent, type Distribution } from "./scores";

/** Results under this many answers get a "small sample" note (spec §5.2). */
export const SMALL_SAMPLE = 30;

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);

/* ------------------------------ labels ------------------------------ */

export function questionLabel(def: SurveyDefinition, q: QuestionDef, language: string) {
  return stripFormatting(q.texts[language]?.text || q.texts[def.defaultLanguage]?.text || Object.values(q.texts)[0]?.text || q.key);
}

export function optionLabels(def: SurveyDefinition, q: QuestionDef, language: string) {
  if (q.type === "YES_NO") {
    const yn = yesNoLabels(def, q, language);
    return [
      { key: "yes", label: yn.yes, isOther: false },
      { key: "no", label: yn.no, isOther: false },
    ];
  }
  return q.options.map((o) => ({
    key: o.key,
    label: stripFormatting(o.labels[language] || o.labels[def.defaultLanguage] || o.value),
    isOther: o.isOther,
  }));
}

/* ------------------------------ raw counts ------------------------------ */

export interface RawCounts {
  status: Map<string, { answered: number; skipped: number }>;
  selections: Map<string, Map<string, number>>;
  numbers: Map<string, Distribution>;
  other: Map<string, number>;
  texts: Map<string, { text: string; at: Date; responseId: string }[]>;
}

/**
 * Two GROUP BY scans for every question of a survey at once (plus the
 * latest texts). They start from the counted responses and read answers
 * and selections from covering indexes (STRAIGHT_JOIN keeps that order),
 * which keeps 100,000 responses well under a second.
 */
export async function rawCounts(where: Prisma.Sql, surveyId: string, withTexts = true, textKeys: string[] = []): Promise<RawCounts> {
  const [answerRows, selections, texts] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT a.questionKey AS k, a.status AS s, a.valueNumber AS v, COUNT(*) AS n
      FROM responses r STRAIGHT_JOIN answers a ON a.responseId = r.id
      WHERE ${where}
      GROUP BY a.questionKey, a.status, a.valueNumber`,
    db.$queryRaw<Row[]>`
      SELECT s.questionKey AS k, s.optionKey AS o, s.rowKey AS rk, COUNT(*) AS n
      FROM responses r STRAIGHT_JOIN answer_selections s ON s.responseId = r.id
      WHERE ${where}
      GROUP BY s.questionKey, s.optionKey, s.rowKey`,
    withTexts && textKeys.length
      ? db.$queryRaw<Row[]>`
      SELECT k, t, at, rid FROM (
        SELECT a.questionKey AS k, a.valueText AS t, a.answeredAt AS at, a.responseId AS rid,
               ROW_NUMBER() OVER (PARTITION BY a.questionKey ORDER BY a.answeredAt DESC, a.id DESC) AS rn
        FROM answers a JOIN responses r ON r.id = a.responseId
        WHERE a.surveyId = ${surveyId} AND a.questionKey IN (${Prisma.join(textKeys)}) AND a.status = 'ANSWERED' AND a.valueText IS NOT NULL AND ${where}
      ) x WHERE rn <= 5`
      : Promise.resolve([] as Row[]),
  ]);
  const status: Row[] = [];
  const numbers: Row[] = [];
  for (const r of answerRows) {
    status.push(r);
    if (r.v != null) numbers.push(r);
  }

  const out: RawCounts = { status: new Map(), selections: new Map(), numbers: new Map(), other: new Map(), texts: new Map() };
  for (const r of status) {
    const e = out.status.get(String(r.k)) ?? { answered: 0, skipped: 0 };
    if (r.s === "ANSWERED") e.answered += num(r.n);
    else if (r.s === "SKIPPED") e.skipped += num(r.n);
    out.status.set(String(r.k), e);
  }
  for (const r of selections) {
    const m = out.selections.get(String(r.k)) ?? new Map<string, number>();
    // Grid cells are counted as "row:column".
    m.set(r.rk != null ? gridCell(String(r.rk), String(r.o)) : String(r.o), num(r.n));
    out.selections.set(String(r.k), m);
  }
  for (const r of numbers) {
    const d = out.numbers.get(String(r.k)) ?? {};
    d[num(r.v)] = (d[num(r.v)] ?? 0) + num(r.n);
    out.numbers.set(String(r.k), d);
  }
  for (const r of texts) {
    const list = out.texts.get(String(r.k)) ?? [];
    list.push({ text: String(r.t), at: new Date(r.at as Date), responseId: String(r.rid) });
    out.texts.set(String(r.k), list);
  }
  for (const list of out.texts.values()) list.sort((a, b) => b.at.getTime() - a.at.getTime());
  return out;
}

/* ------------------------------ one question ------------------------------ */

export function buildQuestion(def: SurveyDefinition, q: MergedQuestion, no: number, raw: RawCounts, language: string, smallSample: number = SMALL_SAMPLE): QuestionResult {
  const st = raw.status.get(q.key) ?? { answered: 0, skipped: 0 };
  const base: QuestionResult = {
    key: q.key,
    no,
    type: q.type,
    text: questionLabel(def, q, language),
    removed: q.removed,
    optionChange: q.optionChange
      ? {
          version: q.optionChange.version,
          missingInOlder: optionLabels(def, q, language).filter((o) => q.optionChange!.missingInOlder.includes(o.key)).map((o) => o.label),
        }
      : null,
    answered: st.answered,
    skipped: st.skipped,
    smallSample: st.answered < smallSample,
  };
  const texts = q.texts[language] ?? q.texts[def.defaultLanguage];

  switch (q.type) {
    case "SINGLE_CHOICE":
    case "MULTIPLE_CHOICE":
    case "DROPDOWN":
    case "YES_NO": {
      const counts = raw.selections.get(q.key) ?? new Map<string, number>();
      // Multiple choice: % of respondents, so totals can exceed 100%.
      return {
        ...base,
        options: optionLabels(def, q, language).map((o) => ({ ...o, count: counts.get(o.key) ?? 0, pct: percent(counts.get(o.key) ?? 0, st.answered) })),
        // Answers that picked an "Other" option (their texts are in Text answers).
        otherCount: q.options.filter((o) => o.isOther).reduce((sum, o) => sum + (counts.get(o.key) ?? 0), 0),
      };
    }
    case "CHOICE_GRID":
    case "CHECKBOX_GRID": {
      const counts = raw.selections.get(q.key) ?? new Map<string, number>();
      const columns = optionLabels(def, q, language).map((o) => ({ key: o.key, label: o.label }));
      return {
        ...base,
        grid: {
          columns,
          rows: (q.rows ?? []).map((r) => {
            const cells = columns.map((c) => counts.get(gridCell(r.key, c.key)) ?? 0);
            return {
              key: r.key,
              label: stripFormatting(r.labels[language] || r.labels[def.defaultLanguage] || r.value),
              counts: cells,
              pcts: cells.map((n) => percent(n, st.answered)),
            };
          }),
        },
      };
    }
    case "RATING":
    case "NPS":
    case "LINEAR_SCALE":
    case "NUMBER": {
      const d = raw.numbers.get(q.key) ?? {};
      const values = Object.keys(d).map(Number);
      const range = q.type === "NUMBER" ? null : [scaleRange(q).min, scaleRange(q).max];
      const distribution = range
        ? Array.from({ length: range[1] - range[0] + 1 }, (_, i) => range[0] + i).map((v) => ({ value: v, count: d[v] ?? 0, pct: percent(d[v] ?? 0, st.answered) }))
        : values.sort((a, b) => a - b).map((v) => ({ value: v, count: d[v], pct: percent(d[v], st.answered) }));
      return {
        ...base,
        distribution,
        average: average(d),
        median: median(d),
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
        ...(q.type === "RATING" ? { csat: csat(d) } : {}),
        ...(q.type === "NPS" ? { nps: nps(d) } : {}),
        ...(q.type === "NUMBER" ? { histogram: histogram(d) } : {}),
        lowLabel: texts?.lowLabel ? stripFormatting(texts.lowLabel) : undefined,
        highLabel: texts?.highLabel ? stripFormatting(texts.highLabel) : undefined,
      };
    }
    case "TEXT":
    case "PARAGRAPH":
    case "DATE":
    case "TIME":
      return {
        ...base,
        latestTexts: (raw.texts.get(q.key) ?? []).map((t) => ({ text: t.text, at: t.at.toISOString(), responseId: t.responseId })),
      };
    // Files are opened from each response; the results show how many people sent one.
    case "FILE_UPLOAD":
      return base;
  }
}

export { TEXT_RESULT_TYPES };

export async function questionResults(
  scope: Scope,
  surveyId: string,
  def: SurveyDefinition,
  questions: MergedQuestion[],
  f: AnalyticsFilter,
  language: string,
  options: { partial?: boolean; withTexts?: boolean } = {},
) {
  const partial = (options.partial ?? true) && f.includePartial;
  const where = responseSql(scope, f, { surveyId, partial });
  const textKeys = questions.filter((q) => TEXT_RESULT_TYPES.includes(q.type)).map((q) => q.key);
  const withTexts = options.withTexts ?? true;
  // Summary and Questions share these counts (same filters → same scan).
  const raw = await cached(`raw|${surveyId}|${scopeKey(scope)}|${filterKey({ ...f, includePartial: partial })}|${withTexts}`, TTL_LIVE, () => rawCounts(where, surveyId, withTexts, textKeys));
  const small = await getSetting("scores.smallSample");
  return questions.map((q, i) => buildQuestion(def, q, i + 1, raw, language, small));
}

/* ------------------------------ summary ------------------------------ */

/** Score distributions of one question split by a response field. */
async function scoreByField(where: Prisma.Sql, surveyId: string, key: string, field: "region" | "customerType") {
  const rows =
    field === "region"
      ? await db.$queryRaw<Row[]>`
          SELECT rg.name AS g, a.valueNumber AS v, COUNT(*) AS n
          FROM responses r STRAIGHT_JOIN answers a ON a.responseId = r.id AND a.questionKey = ${key} JOIN regions rg ON rg.id = r.regionId
          WHERE a.valueNumber IS NOT NULL AND ${where}
          GROUP BY rg.name, a.valueNumber`
      : await db.$queryRaw<Row[]>`
          SELECT r.customerType AS g, a.valueNumber AS v, COUNT(*) AS n
          FROM responses r STRAIGHT_JOIN answers a ON a.responseId = r.id AND a.questionKey = ${key}
          WHERE a.valueNumber IS NOT NULL AND r.customerType IS NOT NULL AND ${where}
          GROUP BY r.customerType, a.valueNumber`;
  const groups = new Map<string, Distribution>();
  for (const r of rows) {
    const d = groups.get(String(r.g)) ?? {};
    d[num(r.v)] = num(r.n);
    groups.set(String(r.g), d);
  }
  return groups;
}

/** Completed responses per local day (or per week from Monday when the range is long). */
export function timeSeries(rows: { day: string; n: number }[], from: Date | null, to: Date | null): { points: SeriesPoint[]; unit: "day" | "week" } {
  const byDay = new Map(rows.map((r) => [r.day, r.n]));
  const first = from ? localDay(from) : rows.map((r) => r.day).sort()[0];
  const last = to ? localDay(new Date(to.getTime() - 1)) : localDay(new Date());
  if (!first) return { points: [], unit: "day" };
  const days: string[] = [];
  for (let d = new Date(`${first}T00:00:00Z`); localDayUtc(d) <= last && days.length < 2000; d = new Date(d.getTime() + 86_400_000)) days.push(localDayUtc(d));
  if (days.length <= 90) return { points: days.map((d) => ({ label: d, count: byDay.get(d) ?? 0 })), unit: "day" };
  const weeks = new Map<string, number>();
  for (const d of days) {
    const date = new Date(`${d}T00:00:00Z`);
    const monday = new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * 86_400_000);
    const key = localDayUtc(monday);
    weeks.set(key, (weeks.get(key) ?? 0) + (byDay.get(d) ?? 0));
  }
  return { points: [...weeks].map(([label, count]) => ({ label, count })), unit: "week" };
}

const localDayUtc = (d: Date) => d.toISOString().slice(0, 10);

export async function overTime(where: Prisma.Sql, from: Date | null, to: Date | null) {
  const rows = await db.$queryRaw<Row[]>`
    SELECT DATE(DATE_ADD(r.completedAt, INTERVAL 3 HOUR)) AS d, COUNT(*) AS n
    FROM responses r WHERE ${where}
    GROUP BY d ORDER BY d`;
  return timeSeries(
    rows.map((r) => ({ day: r.d instanceof Date ? r.d.toISOString().slice(0, 10) : String(r.d).slice(0, 10), n: num(r.n) })),
    from,
    to,
  );
}

export async function byRegion(where: Prisma.Sql): Promise<SeriesPoint[]> {
  const rows = await db.$queryRaw<Row[]>`
    SELECT rg.name AS g, COUNT(*) AS n FROM responses r LEFT JOIN regions rg ON rg.id = r.regionId
    WHERE ${where} GROUP BY rg.name ORDER BY n DESC, g`;
  return rows.map((r) => ({ label: r.g == null ? "—" : String(r.g), count: num(r.n) }));
}

/** By share link source; responses without a link use their channel. */
export async function bySource(where: Prisma.Sql): Promise<SeriesPoint[]> {
  const rows = await db.$queryRaw<Row[]>`
    SELECT COALESCE(sl.source, r.channel) AS g, COUNT(*) AS n FROM responses r LEFT JOIN share_links sl ON sl.id = r.shareLinkId
    WHERE ${where} GROUP BY g ORDER BY n DESC, g`;
  return rows.map((r) => ({ label: String(r.g), count: num(r.n) }));
}

export interface SummaryOptions {
  npsKey?: string;
  csatKey?: string;
  now?: Date;
}

export async function summaryResult(
  scope: Scope,
  survey: { id: string; startAt: Date | null; responseLimit: number | null; quotas: { region: { name: string; id: string }; target: number; achieved: number }[] },
  def: SurveyDefinition,
  questions: MergedQuestion[],
  f: AnalyticsFilter,
  language: string,
  o: SummaryOptions = {},
): Promise<SummaryResult> {
  const counted = responseSql(scope, f, { surveyId: survey.id, now: o.now });
  const started = responseSql(scope, f, { surveyId: survey.id, anyStatus: true, now: o.now });
  const range = filterRange(f, o.now);

  // Which questions give the NPS and CSAT cards is known from the definition,
  // so every query can run at once.
  const active = questions.filter((q) => !q.removed);
  const npsDef = active.find((q) => q.type === "NPS" && q.key === o.npsKey) ?? active.find((q) => q.type === "NPS");
  const csatDef = active.find((q) => q.type === "RATING" && q.key === o.csatKey) ?? active.find((q) => q.type === "RATING");

  const [kpi, startedRows, durations, time, regions, sources, scored, npsRegions, csatTypes] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT COUNT(*) AS n, COALESCE(SUM(r.qualityStatus = 'FLAGGED'), 0) AS flagged FROM responses r WHERE ${counted}`,
    db.$queryRaw<Row[]>`SELECT COUNT(*) AS n FROM responses r WHERE ${started}`,
    db.$queryRaw<Row[]>`SELECT r.durationSeconds AS v, COUNT(*) AS n FROM responses r WHERE ${counted} AND r.durationSeconds IS NOT NULL GROUP BY r.durationSeconds`,
    overTime(counted, range.from ?? survey.startAt, range.to),
    byRegion(counted),
    bySource(counted),
    // Scores never include partial answers.
    questionResults(scope, survey.id, def, questions, { ...f, includePartial: false }, language, { partial: false }),
    npsDef ? scoreByField(counted, survey.id, npsDef.key, "region") : Promise.resolve(new Map<string, Distribution>()),
    csatDef ? scoreByField(counted, survey.id, csatDef.key, "customerType") : Promise.resolve(new Map<string, Distribution>()),
  ]);

  const completed = num(kpi[0]?.n);
  const startedCount = num(startedRows[0]?.n);
  const durationDist: Distribution = Object.fromEntries(durations.map((r) => [num(r.v), num(r.n)]));
  const activeResults = scored.filter((q) => !q.removed);
  const npsQs = activeResults.filter((q) => q.type === "NPS");
  const csatQs = activeResults.filter((q) => q.type === "RATING");
  const npsQ = npsQs.find((q) => q.key === npsDef?.key);
  const csatQ = csatQs.find((q) => q.key === csatDef?.key);

  const toGroups = (m: Map<string, Distribution>, score: (d: Distribution) => number | null): GroupScore[] =>
    [...m].flatMap(([label, d]) => {
      const value = score(d);
      const n = Object.values(d).reduce((a, b) => a + b, 0);
      return value == null ? [] : [{ label, value, n }];
    });

  const findings = keyFindings(
    {
      questions: activeResults,
      npsByRegion: toGroups(npsRegions, (d) => nps(d)?.score ?? null),
      csatByCustomerType: toGroups(csatTypes, csat),
    },
    (key, params) => msg(`analytics.findings.${key}`, params),
  );

  return {
    completed,
    started: startedCount,
    completionRate: percent(completed, startedCount),
    medianSeconds: median(durationDist),
    flagged: num(kpi[0]?.flagged),
    quotas: survey.quotas.map((q) => ({ region: q.region.name, target: q.target, achieved: q.achieved })),
    responseLimit: survey.responseLimit,
    overTime: time.points,
    overTimeUnit: time.unit,
    byRegion: regions,
    bySource: sources,
    npsQuestions: npsQs.map((q) => ({ key: q.key, text: q.text })),
    csatQuestions: csatQs.map((q) => ({ key: q.key, text: q.text })),
    nps: npsQ?.nps ? { ...npsQ.nps, key: npsQ.key } : null,
    csat: csatQ ? { key: csatQ.key, text: csatQ.text, value: csatQ.csat ?? null, n: csatQ.answered, average: csatQ.average ?? null } : null,
    findings,
  };
}
