/**
 * Data analysis and insights: the statistics. Pure functions (no database),
 * so they are easy to test and to explain:
 *
 * - The **score** of a respondent is 100 / 0 / −100 for NPS (promoter /
 *   passive / detractor) or 100 / 0 for a 1–5 rating (satisfied 4–5 or not).
 *   The mean of these values is exactly the NPS or the CSAT %, so ordinary
 *   means, confidence intervals and t-tests apply.
 * - **Drivers**: how strongly each question goes with the score (eta² for
 *   choices, r² for numbers), and which answers score highest and lowest.
 * - **Opportunities**: answers that pull the score down the most, weighted by
 *   how many people gave them.
 */

/**
 * nps: 100 / 0 / −100 · csat: 100 / 0 (rating 4–5) · share: 100 when the
 * respondent gave the chosen answer, else 0 (yes/no, single choice) ·
 * mean: the number itself (number questions).
 */
export type ScoreMetric = "nps" | "csat" | "share" | "mean";

/** One respondent for the analysis. */
export interface Respondent {
  id: string;
  score: number | null;
  /** Segment keys: region, customerType, channel, agent. */
  segments: Record<string, string | null>;
  /** Choice answers (option keys) and numbers, by question key. */
  choices: Record<string, string[]>;
  numbers: Record<string, number>;
  completedAt: Date | null;
}

export function npsPoints(v: number): number {
  return v >= 9 ? 100 : v >= 7 ? 0 : -100;
}
export function csatPoints(v: number): number {
  return v >= 4 ? 100 : 0;
}
export function scoreOf(metric: ScoreMetric, v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return null;
  return metric === "nps" ? npsPoints(v) : metric === "csat" ? csatPoints(v) : v;
}

/** share: 100 when the chosen option is among the respondent's answers (null when they didn't answer). */
export function shareScore(choices: string[] | undefined, option: string) {
  if (!choices?.length) return null;
  return choices.includes(option) ? 100 : 0;
}

/* ------------------------------ basic statistics ------------------------------ */

export interface MeanStats {
  n: number;
  mean: number;
  sd: number;
  /** Half-width of the 95 % confidence interval. */
  margin: number;
}

export function meanStats(values: number[]): MeanStats | null {
  const n = values.length;
  if (!n) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  return { n, mean, sd, margin: n > 1 ? tCritical95(n - 1) * (sd / Math.sqrt(n)) : 0 };
}

/** Two-sided 95 % critical value of Student's t (exact table to 30, then a close approximation). */
export function tCritical95(df: number): number {
  const table = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];
  if (df < 1) return Infinity;
  if (df <= 30) return table[Math.floor(df) - 1];
  return 1.96 + 2.4 / df;
}

export interface WelchResult {
  diff: number;
  t: number;
  df: number;
  significant: boolean;
}

/** Welch's t-test: is the mean of `a` different from the mean of `b` (95 %)? */
export function welch(a: MeanStats, b: MeanStats): WelchResult | null {
  if (a.n < 2 || b.n < 2) return null;
  const va = a.sd ** 2 / a.n;
  const vb = b.sd ** 2 / b.n;
  const diff = a.mean - b.mean;
  if (va + vb === 0) return { diff, t: diff === 0 ? 0 : Infinity, df: a.n + b.n - 2, significant: diff !== 0 };
  const t = diff / Math.sqrt(va + vb);
  const df = (va + vb) ** 2 / (va ** 2 / (a.n - 1) + vb ** 2 / (b.n - 1));
  return { diff, t, df, significant: Math.abs(t) > tCritical95(df) };
}

/** Pearson correlation of paired values. */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 3 || ys.length !== n) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/** Eta squared: share of the score's variance explained by the groups. */
export function etaSquared(groups: number[][]): number | null {
  const all = groups.flat();
  if (all.length < 3 || groups.filter((g) => g.length).length < 2) return null;
  const grand = all.reduce((a, b) => a + b, 0) / all.length;
  const total = all.reduce((a, b) => a + (b - grand) ** 2, 0);
  if (!total) return 0;
  const between = groups.reduce((a, g) => (g.length ? a + g.length * ((g.reduce((x, y) => x + y, 0) / g.length) - grand) ** 2 : a), 0);
  return between / total;
}

/** Cohen-style labels for eta² / r². */
export type Strength = "strong" | "moderate" | "weak" | "none";
export function strengthOf(effect: number): Strength {
  return effect >= 0.14 ? "strong" : effect >= 0.06 ? "moderate" : effect >= 0.01 ? "weak" : "none";
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/* ------------------------------ drivers ------------------------------ */

export interface DriverQuestion {
  key: string;
  type: string; // SINGLE_CHOICE | MULTIPLE_CHOICE | DROPDOWN | YES_NO | RATING | NUMBER | NPS | LINEAR_SCALE
}

export interface DriverGroup {
  key: string;
  n: number;
  /** Mean score of the people who gave this answer. */
  score: number;
  /** Share of answering respondents (%). */
  share: number;
}

export interface Driver {
  key: string;
  type: string;
  n: number;
  /** eta² (choices) or r² (numbers), 0–1. */
  effect: number;
  strength: Strength;
  /** Numbers only: +1 higher values go with higher scores, −1 lower. */
  direction: 1 | -1 | null;
  groups: DriverGroup[];
  best: DriverGroup | null;
  worst: DriverGroup | null;
}

export function drivers(respondents: Respondent[], questions: DriverQuestion[], options: { minGroup?: number; exclude?: string } = {}): Driver[] {
  const minGroup = options.minGroup ?? 10;
  const scored = respondents.filter((r) => r.score != null);
  const out: Driver[] = [];
  for (const q of questions) {
    if (q.key === options.exclude) continue;
    if (q.type === "RATING" || q.type === "NUMBER" || q.type === "NPS" || q.type === "LINEAR_SCALE") {
      const pairs = scored.filter((r) => Number.isFinite(r.numbers[q.key]));
      if (pairs.length < minGroup) continue;
      const r = pearson(pairs.map((p) => p.numbers[q.key]), pairs.map((p) => p.score!));
      if (r == null) continue;
      // Groups by value (ratings) for the "best/worst" answers.
      const byValue = new Map<string, number[]>();
      if (q.type !== "NUMBER") for (const p of pairs) byValue.set(String(p.numbers[q.key]), [...(byValue.get(String(p.numbers[q.key])) ?? []), p.score!]);
      const groups = groupStats(byValue, pairs.length);
      out.push({ key: q.key, type: q.type, n: pairs.length, effect: r * r, strength: strengthOf(r * r), direction: r >= 0 ? 1 : -1, groups, ...ends(groups, minGroup) });
      continue;
    }
    // Choices: one group per option. Multiple choice: picked vs not picked, per option.
    const answering = scored.filter((r) => r.choices[q.key]?.length);
    if (answering.length < minGroup) continue;
    const byOption = new Map<string, number[]>();
    for (const r of answering) for (const o of r.choices[q.key]) byOption.set(o, [...(byOption.get(o) ?? []), r.score!]);
    let effect: number | null;
    if (q.type === "MULTIPLE_CHOICE") {
      // The strongest single option (picked vs not) stands for the question.
      effect = Math.max(0, ...[...byOption.keys()].map((o) => etaSquared([answering.filter((r) => r.choices[q.key].includes(o)).map((r) => r.score!), answering.filter((r) => !r.choices[q.key].includes(o)).map((r) => r.score!)]) ?? 0));
    } else effect = etaSquared([...byOption.values()]);
    if (effect == null) continue;
    const groups = groupStats(byOption, answering.length);
    out.push({ key: q.key, type: q.type, n: answering.length, effect, strength: strengthOf(effect), direction: null, groups, ...ends(groups, minGroup) });
  }
  return out.sort((a, b) => b.effect - a.effect);
}

function groupStats(map: Map<string, number[]>, base: number): DriverGroup[] {
  return [...map].map(([key, values]) => ({ key, n: values.length, score: round1(values.reduce((a, b) => a + b, 0) / values.length), share: round1((values.length / base) * 100) }));
}

function ends(groups: DriverGroup[], minGroup: number) {
  const big = groups.filter((g) => g.n >= minGroup).sort((a, b) => b.score - a.score);
  return big.length >= 2 ? { best: big[0], worst: big[big.length - 1] } : { best: null, worst: null };
}

/* ------------------------------ opportunities ------------------------------ */

export interface Opportunity {
  questionKey: string;
  optionKey: string;
  share: number;
  score: number;
  /** Points the overall score would gain if these people scored like everyone else. */
  gain: number;
}

export function opportunities(driverList: Driver[], overall: number, limit = 5): Opportunity[] {
  const out: Opportunity[] = [];
  for (const d of driverList) {
    if (d.strength === "none" || d.type === "NUMBER") continue;
    for (const g of d.groups) {
      if (g.score >= overall || g.n < 10) continue;
      out.push({ questionKey: d.key, optionKey: g.key, share: g.share, score: g.score, gain: round1((g.share / 100) * (overall - g.score) * (d.type === "MULTIPLE_CHOICE" ? 0.5 : 1)) });
    }
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, limit);
}

/* ------------------------------ trend ------------------------------ */

export interface TrendPoint {
  label: string;
  n: number;
  score: number | null;
  /** Far from the usual weeks (|z| > 2). */
  unusual: boolean;
}

/** Weekly (or daily, for short periods) score, and weeks far from the rest. */
export function trend(respondents: Respondent[], unit: "day" | "week", minPoint = 5): TrendPoint[] {
  const by = new Map<string, number[]>();
  for (const r of respondents) {
    if (r.score == null || !r.completedAt) continue;
    const local = new Date(r.completedAt.getTime() + 3 * 3_600_000);
    if (unit === "week") local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7)); // Monday
    const label = local.toISOString().slice(0, 10);
    by.set(label, [...(by.get(label) ?? []), r.score]);
  }
  const points = [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, v]) => ({ label, n: v.length, score: v.length >= minPoint ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null, unusual: false }));
  const scores = points.map((p) => p.score).filter((s): s is number => s != null);
  const st = meanStats(scores);
  if (st && st.n >= 4 && st.sd > 0) for (const p of points) p.unusual = p.score != null && Math.abs((p.score - st.mean) / st.sd) > 2;
  return points;
}

/* ------------------------------ text ------------------------------ */

/**
 * Words that low scorers use more than high scorers, and the other way
 * round (smoothed log ratio; a word must appear at least `minCount` times).
 */
export function distinctiveWords(low: string[][], high: string[][], minCount = 3, limit = 8) {
  const count = (docs: string[][]) => {
    const m = new Map<string, number>();
    for (const words of docs) for (const w of new Set(words)) m.set(w, (m.get(w) ?? 0) + 1);
    return m;
  };
  const lo = count(low);
  const hi = count(high);
  const words = new Set([...lo.keys(), ...hi.keys()]);
  const scored = [...words]
    .filter((w) => (lo.get(w) ?? 0) + (hi.get(w) ?? 0) >= minCount)
    .map((w) => {
      const a = ((lo.get(w) ?? 0) + 0.5) / (low.length + 1);
      const b = ((hi.get(w) ?? 0) + 0.5) / (high.length + 1);
      return { word: w, low: lo.get(w) ?? 0, high: hi.get(w) ?? 0, ratio: Math.log(a / b) };
    });
  return {
    low: scored.filter((s) => s.ratio > 0.4 && s.low >= 2).sort((a, b) => b.ratio - a.ratio || b.low - a.low).slice(0, limit),
    high: scored.filter((s) => s.ratio < -0.4 && s.high >= 2).sort((a, b) => a.ratio - b.ratio || b.high - a.high).slice(0, limit),
  };
}

/* ------------------------------ answers (no score needed) ------------------------------ */

export interface AnswerSummary {
  key: string;
  n: number;
  top: { key: string; share: number } | null;
  /** Numbers: the average. */
  mean: number | null;
  /** For the chart: every answer (choices) or value / range (numbers), with count and share. */
  distribution: { key: string; count: number; share: number }[];
}

/** Up to 8 equal ranges for number answers ("20–24"); ratings and NPS keep one bar per value. */
function numberBuckets(values: number[], discrete: boolean) {
  const counts = new Map<string, number>();
  if (discrete) {
    for (const v of values) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
    return [...counts].sort((a, b) => Number(a[0]) - Number(b[0]));
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const distinct = new Set(values).size;
  if (distinct <= 10) {
    for (const v of values) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
    return [...counts].sort((a, b) => Number(a[0]) - Number(b[0]));
  }
  const width = Math.max(1, Math.ceil((max - min + 1) / 8));
  const out: [string, number][] = [];
  for (let lo = min; lo <= max; lo += width) {
    const hi = lo + width - 1;
    out.push([width === 1 ? String(lo) : `${lo}–${hi}`, values.filter((v) => v >= lo && v <= hi).length]);
  }
  return out;
}

/** The most common answer (choices) or the average (numbers) of every question, with its distribution. */
export function answerSummary(respondents: Respondent[], questions: DriverQuestion[]): AnswerSummary[] {
  return questions.map((q) => {
    if (q.type === "NUMBER" || q.type === "RATING" || q.type === "NPS" || q.type === "LINEAR_SCALE") {
      const values = respondents.map((r) => r.numbers[q.key]).filter((v) => Number.isFinite(v));
      const distribution = values.length ? numberBuckets(values, q.type !== "NUMBER").map(([key, count]) => ({ key, count, share: round1((count / values.length) * 100) })) : [];
      return { key: q.key, n: values.length, top: null, mean: values.length ? round1(values.reduce((a, b) => a + b, 0) / values.length) : null, distribution };
    }
    const answering = respondents.filter((r) => r.choices[q.key]?.length);
    const counts = new Map<string, number>();
    for (const r of answering) for (const o of r.choices[q.key]) counts.set(o, (counts.get(o) ?? 0) + 1);
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    const [topKey, topCount] = sorted[0] ?? [];
    return {
      key: q.key,
      n: answering.length,
      top: topKey ? { key: topKey, share: round1((topCount! / answering.length) * 100) } : null,
      mean: null,
      distribution: sorted.map(([key, count]) => ({ key, count, share: round1((count / answering.length) * 100) })),
    };
  });
}

/** NPS / CSAT / share make-up: % at the top (100), middle (0, NPS only) and bottom. */
export function composition(metric: ScoreMetric, scores: number[]) {
  if (metric === "mean" || !scores.length) return null;
  const pct = (v: number) => round1((scores.filter((s) => s === v).length / scores.length) * 100);
  return metric === "nps" ? { positive: pct(100), neutral: pct(0), negative: pct(-100) } : { positive: pct(100), neutral: null, negative: pct(0) };
}
