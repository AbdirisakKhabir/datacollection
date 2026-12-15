import { Prisma } from "@/generated/prisma/client";
import type { AnalyticsFilter } from "@/lib/validation/analytics";
import { db } from "../db";
import type { ResultsSurvey } from "../services/results";
import { optionLabels, questionLabel } from "./aggregate";
import type { Scope } from "./countable";
import { previousPeriod } from "./dates";
import { filterRange, responseSql } from "./filters";
import * as st from "./insights-stats";
import { tokenize, STOP_WORDS, topWords as topWordsOf } from "./text";

/**
 * Data analysis and insights for one survey: loads the counted responses
 * (same rules and filters as Results) and runs insights-stats on them.
 * Read-only. The page writes the sentences in the user's language.
 */

/** At most this many respondents are analysed (the most recent ones); the page says so. */
export const MAX_RESPONDENTS = 20_000;
export const MIN_GROUP = 10;
const DRIVER_TYPES = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO", "RATING", "NUMBER", "NPS", "LINEAR_SCALE"];

export interface InsightsOptions {
  /** The score question; default: the first NPS, rating, yes/no, single choice, then number question. */
  targetKey?: string | null;
  /** Yes/no and single choice: the answer whose share is the score (default "yes" / the first option). */
  targetOption?: string | null;
  language: string;
}

/** Questions that can be the score, in the order a default is picked. */
const TARGET_TYPES = ["NPS", "RATING", "YES_NO", "SINGLE_CHOICE", "DROPDOWN", "LINEAR_SCALE", "NUMBER"] as const;
const METRIC: Record<(typeof TARGET_TYPES)[number], st.ScoreMetric> = { NPS: "nps", RATING: "csat", YES_NO: "share", SINGLE_CHOICE: "share", DROPDOWN: "share", LINEAR_SCALE: "mean", NUMBER: "mean" };

type Row = { id: string; regionId: string | null; customerType: string | null; channel: string; collectedById: string | null; completedAt: Date | null };

interface Target {
  key: string;
  metric: st.ScoreMetric;
  option: string | null;
}

async function loadRespondents(where: Prisma.Sql, keys: { numbers: string[]; choices: string[]; texts: string[] }, target: Target | null) {
  const rows = await db.$queryRaw<Row[]>`
    SELECT r.id, r.regionId, r.customerType, r.channel, r.collectedById, r.completedAt
    FROM responses r WHERE ${where} ORDER BY r.completedAt DESC LIMIT ${MAX_RESPONDENTS}`;
  const byId = new Map<string, st.Respondent & { texts: string[] }>();
  for (const r of rows) {
    byId.set(r.id, {
      id: r.id,
      score: null,
      segments: { region: r.regionId, customerType: r.customerType, channel: r.channel, agent: r.collectedById },
      choices: {},
      numbers: {},
      completedAt: r.completedAt,
      texts: [],
    });
  }
  const ids = [...byId.keys()];
  for (let i = 0; i < ids.length; i += 2000) {
    const chunk = ids.slice(i, i + 2000);
    if (keys.numbers.length) {
      const nums = await db.$queryRaw<{ responseId: string; questionKey: string; valueNumber: number | null }[]>`
        SELECT a.responseId, a.questionKey, a.valueNumber FROM answers a
        WHERE a.responseId IN (${Prisma.join(chunk)}) AND a.questionKey IN (${Prisma.join(keys.numbers)}) AND a.valueNumber IS NOT NULL`;
      for (const a of nums) {
        const r = byId.get(a.responseId);
        if (r && a.valueNumber != null) r.numbers[a.questionKey] = Number(a.valueNumber);
      }
    }
    if (keys.choices.length) {
      const sel = await db.$queryRaw<{ responseId: string; questionKey: string; optionKey: string }[]>`
        SELECT s.responseId, s.questionKey, s.optionKey FROM answer_selections s
        WHERE s.responseId IN (${Prisma.join(chunk)}) AND s.questionKey IN (${Prisma.join(keys.choices)})`;
      for (const s of sel) {
        const r = byId.get(s.responseId);
        if (r) (r.choices[s.questionKey] ??= []).push(s.optionKey);
      }
    }
    if (keys.texts.length) {
      const texts = await db.$queryRaw<{ responseId: string; valueText: string | null }[]>`
        SELECT a.responseId, a.valueText FROM answers a
        WHERE a.responseId IN (${Prisma.join(chunk)}) AND a.questionKey IN (${Prisma.join(keys.texts)}) AND a.valueText IS NOT NULL AND a.valueText <> ''`;
      for (const t of texts) byId.get(t.responseId)?.texts.push(t.valueText!);
    }
  }
  const list = [...byId.values()];
  if (target) for (const r of list) r.score = target.metric === "share" ? st.shareScore(r.choices[target.key], target.option!) : st.scoreOf(target.metric, r.numbers[target.key]);
  return { respondents: list, total: Number((await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM responses r WHERE ${where}`)[0].n) };
}

export async function surveyInsights(scope: Scope, s: ResultsSurvey, f: AnalyticsFilter, o: InsightsOptions) {
  const def = s.merged.current;
  const questions = s.merged.questions;
  // Any NPS, rating, yes/no, single choice or number question can be the score; none is needed.
  const targets = questions.filter((q) => (TARGET_TYPES as readonly string[]).includes(q.type) && !q.removed);
  const target =
    targets.find((q) => q.key === o.targetKey) ?? TARGET_TYPES.map((type) => targets.find((q) => q.type === type)).find(Boolean) ?? null;
  const metric: st.ScoreMetric | null = target ? METRIC[target.type as keyof typeof METRIC] : null;
  const optionsOf = (q: (typeof questions)[number]) => optionLabels(def, q, o.language);
  const targetOption =
    target && metric === "share" ? (optionsOf(target).find((x) => x.key === o.targetOption)?.key ?? (target.type === "YES_NO" ? "yes" : (optionsOf(target)[0]?.key ?? null))) : null;
  const tgt: Target | null = target && metric && (metric !== "share" || targetOption) ? { key: target.key, metric, option: targetOption } : null;

  const drivable = questions.filter((q) => DRIVER_TYPES.includes(q.type));
  const keys = {
    numbers: drivable.filter((q) => ["RATING", "NUMBER", "NPS", "LINEAR_SCALE"].includes(q.type)).map((q) => q.key),
    choices: drivable.filter((q) => ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO"].includes(q.type)).map((q) => q.key),
    texts: questions.filter((q) => q.type === "TEXT" || q.type === "PARAGRAPH").map((q) => q.key),
  };
  const where = responseSql(scope, f, { surveyId: s.id });
  const { respondents, total } = await loadRespondents(where, keys, tgt);
  const scores = respondents.map((r) => r.score).filter((v): v is number => v != null);
  const overall = st.meanStats(scores);

  // The same filters over the period just before (when the period has both ends).
  const range = filterRange(f);
  const prevRange = previousPeriod(range);
  let previous: st.MeanStats | null = null;
  if (prevRange && tgt) {
    const prevWhere = responseSql(scope, f, { surveyId: s.id, range: prevRange });
    const prevKeys = tgt.metric === "share" ? { numbers: [], choices: [tgt.key], texts: [] } : { numbers: [tgt.key], choices: [], texts: [] };
    const prev = await loadRespondents(prevWhere, prevKeys, tgt);
    previous = st.meanStats(prev.respondents.map((r) => r.score).filter((v): v is number => v != null));
  }

  // Labels.
  const qByKey = new Map(questions.map((q) => [q.key, q]));
  const qLabel = (k: string) => {
    const q = qByKey.get(k);
    return q ? questionLabel(def, q, o.language) : k;
  };
  const oLabel = (qk: string, ok: string) => {
    const q = qByKey.get(qk);
    if (!q) return ok;
    if (q.type === "RATING" || q.type === "NPS" || q.type === "LINEAR_SCALE") return ok;
    return optionLabels(def, q, o.language).find((x) => x.key === ok)?.label ?? ok;
  };

  const driverQuestions = drivable.map((q) => ({ key: q.key, type: q.type }));
  const driverList = overall ? st.drivers(respondents, driverQuestions, { minGroup: MIN_GROUP, exclude: target?.key }) : [];
  // Every question's answers: always, with or without a score.
  const summary = st.answerSummary(respondents, driverQuestions);
  const opps = overall ? st.opportunities(driverList, overall.mean) : [];
  const spanDays = (() => {
    const dates = respondents.map((r) => r.completedAt?.getTime()).filter((v): v is number => v != null);
    return dates.length ? (Math.max(...dates) - Math.min(...dates)) / 86_400_000 : 0;
  })();
  const unit: "day" | "week" = spanDays <= 45 ? "day" : "week";
  const trendPoints = overall ? st.trend(respondents, unit, unit === "day" ? 3 : 5) : [];

  // Text: words low scorers use more than high scorers (only for 0/100-style scores); always the top words.
  const words = (texts: string[]) => texts.flatMap((t) => tokenize(t)).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  const withText = respondents.filter((r) => r.texts.length && r.score != null);
  const lowCut = metric === "nps" ? -100 : 0;
  const text =
    metric && metric !== "mean" && withText.length >= 10
      ? st.distinctiveWords(
          withText.filter((r) => r.score === lowCut).map((r) => words(r.texts)),
          withText.filter((r) => r.score === 100).map((r) => words(r.texts)),
        )
      : null;
  const allTexts = respondents.flatMap((r) => r.texts);
  const topWords = allTexts.length ? topWordsOf(allTexts, 20) : [];
  // Completed responses per day/week (always shown).
  const countBy = new Map<string, number>();
  for (const r of respondents) {
    if (!r.completedAt) continue;
    const local = new Date(r.completedAt.getTime() + 3 * 3_600_000);
    if (unit === "week") local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
    const k = local.toISOString().slice(0, 10);
    countBy.set(k, (countBy.get(k) ?? 0) + 1);
  }
  const counts = [...countBy].sort(([a], [b]) => a.localeCompare(b)).map(([label, count]) => ({ label, count }));
  const numbersOfTarget = tgt?.metric === "mean" ? scores : [];
  const scale = !metric ? null : metric === "nps" ? { min: -100, max: 100 } : metric === "mean" ? { min: Math.min(0, ...numbersOfTarget), max: Math.max(1, ...numbersOfTarget) } : { min: 0, max: 100 };

  const flagged = Number((await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM responses r WHERE ${where} AND r.qualityStatus = 'FLAGGED'`)[0].n);

  return {
    survey: { id: s.id, code: s.code, title: s.title },
    targets: targets.map((q) => ({ key: q.key, type: q.type, label: qLabel(q.key), options: q.type === "YES_NO" || q.type === "SINGLE_CHOICE" || q.type === "DROPDOWN" ? optionsOf(q).map((x) => ({ key: x.key, label: x.label })) : [] })),
    target: target && tgt ? { key: target.key, type: target.type, label: qLabel(target.key), metric: tgt.metric, option: tgt.option, optionLabel: tgt.option ? oLabel(target.key, tgt.option) : null } : null,
    scale,
    total,
    analysed: respondents.length,
    sampled: total > respondents.length,
    overall: overall ? { score: Math.round(overall.mean * 10) / 10, margin: Math.round(overall.margin * 10) / 10, n: overall.n, composition: tgt ? st.composition(tgt.metric, scores) : null } : null,
    previous: previous ? { score: Math.round(previous.mean * 10) / 10, n: previous.n, change: overall ? Math.round((overall.mean - previous.mean) * 10) / 10 : null, significant: overall ? Boolean(st.welch(overall, previous)?.significant) : false } : null,
    answers: summary
      .filter((a) => a.n > 0)
      .map((a) => ({
        key: a.key,
        label: qLabel(a.key),
        type: qByKey.get(a.key)?.type ?? "",
        n: a.n,
        top: a.top ? { ...a.top, label: oLabel(a.key, a.top.key) } : null,
        mean: a.mean,
        distribution: a.distribution.map((x) => ({ ...x, label: qByKey.get(a.key)?.type === "NUMBER" ? x.key : oLabel(a.key, x.key) })),
      })),
    counts: { unit, points: counts },
    topWords,
    drivers: driverList.slice(0, 10).map((d) => ({
      key: d.key,
      label: qLabel(d.key),
      type: d.type,
      n: d.n,
      effect: Math.round(d.effect * 1000) / 1000,
      strength: d.strength,
      direction: d.direction,
      groups: d.groups.map((g) => ({ ...g, label: oLabel(d.key, g.key) })).sort((a, b) => b.score - a.score),
    })),
    opportunities: opps.map((x) => ({ ...x, question: qLabel(x.questionKey), option: oLabel(x.questionKey, x.optionKey) })),
    trend: { unit, points: trendPoints },
    text,
    quality: { flagged, flaggedShare: total ? Math.round((flagged / total) * 1000) / 10 : 0, minGroup: MIN_GROUP, excludeFlagged: f.excludeFlagged },
    generatedAt: new Date().toISOString(),
  };
}

export type SurveyInsights = Awaited<ReturnType<typeof surveyInsights>>;
