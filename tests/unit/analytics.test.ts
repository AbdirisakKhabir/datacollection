import { describe, expect, it } from "vitest";
import { timeSeries } from "@/server/analytics/aggregate";
import { customRange, previousPeriod, relativeRange } from "@/server/analytics/dates";
import { keyFindings } from "@/server/analytics/findings";
import { average, csat, csatTone, histogram, median, nps, npsTone, percent } from "@/server/analytics/scores";
import { tokenize, topWords } from "@/server/analytics/text";
import type { QuestionResult } from "@/lib/analytics-types";

describe("scores", () => {
  it("NPS: 50 promoters, 30 passives, 20 detractors → +30", () => {
    expect(nps({ 10: 30, 9: 20, 8: 15, 7: 15, 6: 10, 0: 10 })).toMatchObject({
      score: 30, promoters: 50, passives: 30, detractors: 20, promotersPct: 50, passivesPct: 30, detractorsPct: 20, n: 100,
    });
  });
  it("NPS extremes and no answers", () => {
    expect(nps({ 9: 3, 10: 7 })!.score).toBe(100);
    expect(nps({ 0: 1, 6: 4 })!.score).toBe(-100);
    expect(nps({})).toBeNull();
    // 1 promoter, 2 detractors of 3 → −33.33 → −33
    expect(nps({ 10: 1, 2: 2 })!.score).toBe(-33);
  });
  it("CSAT, average, median and rounding", () => {
    expect(csat({ 5: 2, 4: 1, 3: 1, 1: 2 })).toBe(50);
    expect(csat({ 4: 2, 3: 1 })).toBe(67); // 66.67
    expect(average({ 5: 1, 4: 1, 2: 1 })).toBe(3.7); // 3.666…
    expect(average({})).toBeNull();
    expect(median({ 1: 1, 2: 1, 10: 1 })).toBe(2);
    expect(median({ 1: 1, 3: 1 })).toBe(2);
    expect(csat({})).toBeNull();
  });
  it("percentages: one decimal, null without a base; single choice sums to 100", () => {
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(0, 0)).toBeNull();
    const counts = [214, 400, 231];
    const base = counts.reduce((a, b) => a + b);
    expect(counts.map((c) => percent(c, base)!).reduce((a, b) => a + b)).toBeCloseTo(100, 0);
  });
  it("tones", () => {
    expect([npsTone(-1), npsTone(0), npsTone(30), npsTone(31)]).toEqual(["red", "yellow", "yellow", "green"]);
    expect([csatTone(49), csatTone(50), csatTone(74), csatTone(75)]).toEqual(["red", "yellow", "yellow", "green"]);
  });
  it("histogram: up to 10 bins", () => {
    expect(histogram({ 1: 2, 3: 1 })).toEqual([{ from: 1, to: 1, count: 2 }, { from: 2, to: 2, count: 0 }, { from: 3, to: 3, count: 1 }]);
    const bins = histogram({ 0: 1, 99: 1, 50: 3 });
    expect(bins.length).toBeLessThanOrEqual(10);
    expect(bins.reduce((s, b) => s + b.count, 0)).toBe(5);
  });
});

describe("date ranges in Somaliland time (UTC+3)", () => {
  // 1 Dec 2026, 01:30 local = 30 Nov 22:30 UTC.
  const now = new Date("2026-11-30T22:30:00Z");
  it("today and last 7 days start at local midnight", () => {
    expect(relativeRange("today", now)).toEqual({ from: new Date("2026-11-30T21:00:00Z"), to: new Date("2026-12-01T21:00:00Z") });
    expect(relativeRange("last7", now).from).toEqual(new Date("2026-11-24T21:00:00Z"));
  });
  it("this month and last month across a month end", () => {
    expect(relativeRange("thisMonth", now)).toEqual({ from: new Date("2026-11-30T21:00:00Z"), to: new Date("2026-12-31T21:00:00Z") });
    expect(relativeRange("lastMonth", now)).toEqual({ from: new Date("2026-10-31T21:00:00Z"), to: new Date("2026-11-30T21:00:00Z") });
    // Last month of 1 March in a non-leap year is February (28 days).
    const march = relativeRange("lastMonth", new Date("2027-03-01T06:00:00Z"));
    expect((march.to!.getTime() - march.from!.getTime()) / 86_400_000).toBe(28);
  });
  it("custom ranges include the last day; previous period has the same length", () => {
    const r = customRange(new Date("2026-11-01"), new Date("2026-11-30"));
    expect(r).toEqual({ from: new Date("2026-10-31T21:00:00Z"), to: new Date("2026-11-30T21:00:00Z") });
    expect(previousPeriod(r)).toEqual({ from: new Date("2026-10-01T21:00:00Z"), to: new Date("2026-10-31T21:00:00Z") });
    expect(relativeRange("surveyToDate", now)).toEqual({ from: null, to: null });
  });
  it("time series fills empty days and switches to weeks after 90 days", () => {
    const days = timeSeries([{ day: "2026-11-02", n: 4 }], new Date("2026-10-31T21:00:00Z"), new Date("2026-11-03T21:00:00Z"));
    expect(days).toEqual({ unit: "day", points: [{ label: "2026-11-01", count: 0 }, { label: "2026-11-02", count: 4 }, { label: "2026-11-03", count: 0 }] });
    const weeks = timeSeries([{ day: "2026-03-04", n: 2 }, { day: "2026-03-05", n: 3 }], new Date("2026-01-01T00:00:00Z"), new Date("2026-06-01T00:00:00Z"));
    expect(weeks.unit).toBe("week");
    expect(weeks.points.find((p) => p.label === "2026-03-02")!.count).toBe(5); // Monday of that week
  });
});

describe("text answers", () => {
  it("tokenises Somali words with apostrophes and drops stop words", () => {
    expect(tokenize("Su'aalaha waa FIICAN, iyo internetka!")).toEqual(["su'aalaha", "waa", "fiican", "iyo", "internetka"]);
    expect(topWords(["Internetka waa gaabis", "internetka iyo shabakadda", "The internet is slow and the network"])).toEqual([
      { word: "internetka", count: 2 },
      { word: "gaabis", count: 1 },
      { word: "internet", count: 1 },
      { word: "network", count: 1 },
      { word: "shabakadda", count: 1 },
      { word: "slow", count: 1 },
    ]);
  });
});

describe("key findings", () => {
  const q = (over: Partial<QuestionResult>): QuestionResult => ({
    key: "q", no: 1, type: "SINGLE_CHOICE", text: "Network quality", removed: false, optionChange: null, answered: 100, skipped: 0, smallSample: false, ...over,
  });
  const say = (key: string, p: Record<string, string | number>) => `${key}:${Object.values(p).join("|")}`;
  it("builds sentences from simple rules", () => {
    const out = keyFindings(
      {
        questions: [
          q({ options: [{ key: "good", label: "Good", count: 62, pct: 62 }, { key: "poor", label: "Poor", count: 38, pct: 38 }] }),
          q({ key: "n", type: "NPS", nps: { score: 30, promoters: 50, passives: 30, detractors: 20, promotersPct: 50, passivesPct: 30, detractorsPct: 20, n: 100 } }),
        ],
        npsByRegion: [{ label: "Maroodijeex", value: 41, n: 50 }, { label: "Sool", value: -5, n: 40 }, { label: "Awdal", value: 90, n: 3 }],
        csatByCustomerType: [{ label: "prepaid", value: 74, n: 80 }, { label: "postpaid", value: 58, n: 20 }],
      },
      say,
    );
    expect(out).toEqual([
      "npsOverall:+30|100|50",
      "topOption:62|Good|Network quality",
      "npsHighestRegion:Maroodijeex|+41",
      "npsLowestRegion:Sool|-5",
      "postpaidLess:58|74",
    ]);
  });
});
