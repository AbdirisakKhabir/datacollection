import { describe, expect, it } from "vitest";
import * as st from "@/server/analytics/insights-stats";

/** Data analysis and insights: the statistics on data with known answers. */

function people(n: number, make: (i: number) => Partial<st.Respondent>): st.Respondent[] {
  return Array.from({ length: n }, (_, i) => ({ id: `r${i}`, score: null, segments: {}, choices: {}, numbers: {}, completedAt: new Date(Date.UTC(2026, 9, 1) + (i % 60) * 86_400_000), ...make(i) }));
}

describe("scores", () => {
  it("NPS points average to the NPS; CSAT points to the CSAT %", () => {
    const values = [10, 9, 8, 7, 3, 0];
    const mean = values.map((v): number => st.npsPoints(v)).reduce((a, b) => a + b, 0) / values.length;
    expect(Math.round(mean)).toBe(0); // 2 promoters, 2 detractors
    expect(st.csatPoints(4)).toBe(100);
    expect(st.csatPoints(3)).toBe(0);
    expect(st.scoreOf("nps", null)).toBeNull();
  });

  it("mean, margin and Welch's t-test", () => {
    const a = st.meanStats(Array.from({ length: 100 }, (_, i) => (i < 70 ? 100 : 0)))!;
    expect(a.mean).toBe(70);
    expect(a.margin).toBeGreaterThan(8);
    expect(a.margin).toBeLessThan(10);
    const b = st.meanStats(Array.from({ length: 100 }, (_, i) => (i < 40 ? 100 : 0)))!;
    expect(st.welch(a, b)?.significant).toBe(true);
    const c = st.meanStats(Array.from({ length: 100 }, (_, i) => (i < 66 ? 100 : 0)))!;
    expect(st.welch(a, c)?.significant).toBe(false);
    expect(st.tCritical95(10)).toBeCloseTo(2.228);
    expect(st.tCritical95(1000)).toBeCloseTo(1.96, 1);
  });

  it("correlation and eta squared", () => {
    expect(st.pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1);
    expect(st.pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1);
    expect(st.etaSquared([[100, 100], [0, 0]])).toBe(1);
    expect(st.etaSquared([[100, 0], [100, 0]])).toBe(0);
    expect(st.strengthOf(0.2)).toBe("strong");
    expect(st.strengthOf(0.07)).toBe("moderate");
    expect(st.strengthOf(0.001)).toBe("none");
  });
});

describe("drivers and opportunities", () => {
  // Network "poor" (20 %) are detractors, "good" promoters; region doesn't matter; agent B is much lower.
  const data = people(500, (i) => {
    const network = i % 5 === 0 ? "poor" : i % 5 === 1 ? "ok" : "good";
    const score = network === "poor" ? -100 : network === "ok" ? 0 : i % 7 === 0 ? 0 : 100;
    return {
      score,
      choices: { q_network: [network], q_noise: [i % 2 ? "x" : "y"] },
      numbers: { q_rating: network === "poor" ? 1 : network === "ok" ? 3 : 5, q_age: 20 + (i % 30) },
      segments: { region: i % 2 ? "MJ" : "TG", agent: i % 10 === 0 ? "B" : "A" },
    };
  });

  it("finds the question that drives the score and its best and worst answers", () => {
    const d = st.drivers(data, [{ key: "q_network", type: "SINGLE_CHOICE" }, { key: "q_noise", type: "SINGLE_CHOICE" }, { key: "q_rating", type: "RATING" }, { key: "q_age", type: "NUMBER" }]);
    expect(d[0].key === "q_network" || d[0].key === "q_rating").toBe(true);
    const net = d.find((x) => x.key === "q_network")!;
    expect(net.strength).toBe("strong");
    expect(net.best?.key).toBe("good");
    expect(net.worst).toMatchObject({ key: "poor", score: -100, share: 20 });
    expect(d.find((x) => x.key === "q_rating")?.direction).toBe(1);
    expect(d.find((x) => x.key === "q_noise")?.strength).toBe("none");
  });

  it("ranks opportunities by share × gap", () => {
    const overall = st.meanStats(data.map((r) => r.score!))!.mean;
    const d = st.drivers(data, [{ key: "q_network", type: "SINGLE_CHOICE" }]);
    const o = st.opportunities(d, overall);
    expect(o[0]).toMatchObject({ questionKey: "q_network", optionKey: "poor" });
    expect(o[0].gain).toBeCloseTo(0.2 * (overall + 100), 0);
  });

});

describe("trend and words", () => {
  it("groups by week and marks unusual weeks", () => {
    const rs = people(400, (i) => ({ score: Math.floor(i / 7) % 9 === 4 && i % 60 < 7 ? -100 : i % 3 ? 100 : 0 }));
    const weeks = st.trend(rs, "week");
    expect(weeks.length).toBeGreaterThan(6);
    expect(weeks.every((w) => /^\d{4}-\d{2}-\d{2}$/.test(w.label))).toBe(true);
    const days = st.trend(rs, "day", 3);
    expect(days.length).toBe(60);
  });

  it("finds words low scorers use more", () => {
    const low = [["internet", "slow"], ["slow", "network"], ["slow", "price"], ["price"]];
    const high = [["fast", "network"], ["fast"], ["good", "fast"], ["network"]];
    const w = st.distinctiveWords(low, high, 2);
    expect(w.low.map((x) => x.word)).toContain("slow");
    expect(w.high.map((x) => x.word)).toContain("fast");
    expect(w.low.map((x) => x.word)).not.toContain("network");
  });
});

describe("answers without a score", () => {
  const rs = people(400, (i) => ({
    choices: { q_plan: [i % 2 ? "data" : "voice"], q_ok: [i % 4 === 0 ? "no" : "yes"] },
    numbers: { q_age: 20 + (i % 10) },
    segments: { region: i % 2 ? "MJ" : "TG", customerType: i % 3 ? "prepaid" : "postpaid" },
  }));
  const qs = [{ key: "q_plan", type: "SINGLE_CHOICE" }, { key: "q_ok", type: "YES_NO" }, { key: "q_age", type: "NUMBER" }];

  it("summarises every question", () => {
    const s = st.answerSummary(rs, qs);
    expect(s.find((x) => x.key === "q_ok")?.top).toMatchObject({ key: "yes", share: 75 });
    expect(s.find((x) => x.key === "q_age")?.mean).toBe(24.5);
  });

  it("share scores: 100 for the chosen answer, 0 otherwise, null when not answered", () => {
    expect(st.shareScore(["yes"], "yes")).toBe(100);
    expect(st.shareScore(["no"], "yes")).toBe(0);
    expect(st.shareScore(undefined, "yes")).toBeNull();
    expect(st.scoreOf("mean", 42)).toBe(42);
  });

});

describe("chart data", () => {
  it("answer distributions: every answer for choices, values or ranges for numbers", () => {
    const rs = people(100, (i) => ({ choices: { q: [i % 4 === 0 ? "a" : "b"] }, numbers: { r: 1 + (i % 5), age: 18 + i } }));
    const [choice, rating, age] = st.answerSummary(rs, [{ key: "q", type: "SINGLE_CHOICE" }, { key: "r", type: "RATING" }, { key: "age", type: "NUMBER" }]);
    expect(choice.distribution).toEqual([{ key: "b", count: 75, share: 75 }, { key: "a", count: 25, share: 25 }]);
    expect(rating.distribution.map((d) => d.key)).toEqual(["1", "2", "3", "4", "5"]);
    expect(age.distribution.length).toBeLessThanOrEqual(8);
    expect(age.distribution.reduce((a, d) => a + d.count, 0)).toBe(100);
  });

  it("score make-up: NPS groups, or satisfied / not", () => {
    expect(st.composition("nps", [100, 100, 0, -100])).toEqual({ positive: 50, neutral: 25, negative: 25 });
    expect(st.composition("csat", [100, 0, 0, 0])).toEqual({ positive: 25, neutral: null, negative: 75 });
    expect(st.composition("mean", [3, 4])).toBeNull();
  });
});

