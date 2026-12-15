import { scoreLimits, type ScoreLimits } from "@/shared/score-limits";
/**
 * Score rules (spec §5.3). Pure functions over a distribution
 * `{ value: count }`; they return null when there are no answers.
 */
export type Distribution = Record<number, number>;

export type ScoreTone = "red" | "yellow" | "green";

function total(d: Distribution) {
  return Object.values(d).reduce((a, b) => a + b, 0);
}

function sumWhere(d: Distribution, test: (v: number) => boolean) {
  return Object.entries(d).reduce((sum, [v, n]) => (test(Number(v)) ? sum + n : sum), 0);
}

/** Percentage with one decimal; null when the base is 0. */
export function percent(count: number, base: number): number | null {
  if (!base) return null;
  return Math.round((count / base) * 1000) / 10;
}

export interface NpsResult {
  score: number;
  promoters: number;
  passives: number;
  detractors: number;
  /** Percentages, one decimal. */
  promotersPct: number;
  passivesPct: number;
  detractorsPct: number;
  n: number;
}

/** NPS = % promoters (9–10) − % detractors (0–6), whole number, −100…+100. */
export function nps(d: Distribution): NpsResult | null {
  const n = total(d);
  if (!n) return null;
  const promoters = sumWhere(d, (v) => v >= 9);
  const detractors = sumWhere(d, (v) => v <= 6);
  const passives = n - promoters - detractors;
  return {
    score: Math.round(((promoters - detractors) / n) * 100),
    promoters,
    passives,
    detractors,
    promotersPct: percent(promoters, n)!,
    passivesPct: percent(passives, n)!,
    detractorsPct: percent(detractors, n)!,
    n,
  };
}

/** CSAT = % of 1–5 answers that are 4 or 5, whole number. */
export function csat(d: Distribution): number | null {
  const n = total(d);
  if (!n) return null;
  return Math.round((sumWhere(d, (v) => v >= 4) / n) * 100);
}

/** Mean with one decimal. */
export function average(d: Distribution): number | null {
  const n = total(d);
  if (!n) return null;
  const sum = Object.entries(d).reduce((s, [v, c]) => s + Number(v) * c, 0);
  return Math.round((sum / n) * 10) / 10;
}

export function median(d: Distribution): number | null {
  const n = total(d);
  if (!n) return null;
  const values = Object.keys(d).map(Number).sort((a, b) => a - b);
  const at = (i: number) => {
    let seen = 0;
    for (const v of values) {
      seen += d[v];
      if (seen > i) return v;
    }
    return values[values.length - 1];
  };
  return n % 2 ? at((n - 1) / 2) : (at(n / 2 - 1) + at(n / 2)) / 2;
}

/** Red below / green above the limits in Settings › Scores and reports. */
export function npsTone(score: number, l: ScoreLimits = scoreLimits()): ScoreTone {
  return score < l.npsRedBelow ? "red" : score <= l.npsGreenAbove ? "yellow" : "green";
}

export function csatTone(value: number, l: ScoreLimits = scoreLimits()): ScoreTone {
  return value < l.csatRedBelow ? "red" : value < l.csatGreenAbove ? "yellow" : "green";
}

/** Up to 10 equal-width bins for a number question's histogram. */
export function histogram(d: Distribution, maxBins = 10) {
  const values = Object.keys(d).map(Number).sort((a, b) => a - b);
  if (!values.length) return [];
  const min = values[0];
  const max = values[values.length - 1];
  if (max - min + 1 <= maxBins) {
    return Array.from({ length: max - min + 1 }, (_, i) => ({ from: min + i, to: min + i, count: d[min + i] ?? 0 }));
  }
  const width = Math.ceil((max - min + 1) / maxBins);
  const bins = Array.from({ length: Math.ceil((max - min + 1) / width) }, (_, i) => ({ from: min + i * width, to: min + (i + 1) * width - 1, count: 0 }));
  for (const v of values) bins[Math.floor((v - min) / width)].count += d[v];
  return bins;
}
