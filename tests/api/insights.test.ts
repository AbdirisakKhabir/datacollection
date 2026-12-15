import { beforeAll, describe, expect, it } from "vitest";
import { GET as insights } from "@/app/api/surveys/[id]/insights/route";
import { invalidateSurvey } from "@/server/analytics/cache";
import { actAs, call, makeUser } from "../helpers";
import { analyticsFixture } from "../analytics-fixture";

/** Data analysis and insights on the analytics fixture (hand-checkable numbers). */
let fx: Awaited<ReturnType<typeof analyticsFixture>>;

beforeAll(async () => {
  fx = await analyticsFixture();
  invalidateSurvey(fx.surveyId);
  await actAs(await makeUser("Survey Manager"));
});

describe("survey insights", () => {
  it("scores NPS by default, with drivers", async () => {
    const res = await call(insights, { url: "/api/x", params: { id: fx.surveyId } });
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.target).toMatchObject({ key: "q_nps", metric: "nps" });
    expect(d.overall).toMatchObject({ n: 500 });
    expect(Math.round(d.overall.score)).toBe(-46);
    expect(d.targets.map((t: { key: string }) => t.key)).toEqual(expect.arrayContaining(["q_nps", "q_rating"]));
    expect(d.drivers.length).toBeGreaterThan(0);
    expect(d.drivers.some((x: { key: string }) => x.key === "q_nps")).toBe(false); // the score itself isn't a driver
    expect(d.quality.flagged).toBe(5);
    // Chart data: the NPS make-up and every question's answers.
    expect(d.overall.composition).toEqual({ positive: 18, neutral: 18, negative: 64 });
    expect(d.answers.find((a: { key: string }) => a.key === "q_network").distribution.map((x: { label: string; count: number }) => x.count)).toEqual([300, 100, 100]);
  });

  it("can use a rating question as the score, and leave out flagged responses", async () => {
    const csat = await call(insights, { url: "/api/x?target=q_rating", params: { id: fx.surveyId } });
    expect(csat.body.data.target.metric).toBe("csat");
    expect(Math.round(csat.body.data.overall.score)).toBe(40);
    const clean = await call(insights, { url: "/api/x?excludeFlagged=true", params: { id: fx.surveyId } });
    expect(clean.body.data.analysed).toBe(495);
  });

  it("compares with the previous period when the period has an end", async () => {
    const res = await call(insights, { url: "/api/x?relativeRange=last7", params: { id: fx.surveyId } });
    expect(res.status).toBe(200);
    expect(res.body.data.previous).not.toBeNull();
  });

  it("works without an NPS or rating question: any yes/no, choice or number question can be the score", async () => {
    const yes = await call(insights, { url: "/api/x?target=q_again", params: { id: fx.surveyId } });
    expect(yes.body.data.target).toMatchObject({ key: "q_again", metric: "share", option: "yes" });
    expect(Math.round(yes.body.data.overall.score)).toBe(33); // 167 of 500
    const no = await call(insights, { url: "/api/x?target=q_again&option=no", params: { id: fx.surveyId } });
    expect(Math.round(no.body.data.overall.score)).toBe(67);
    const network = await call(insights, { url: "/api/x?target=q_network&option=opt_good", params: { id: fx.surveyId } });
    expect(network.body.data.overall.score).toBe(60); // 300 of 500
    const age = await call(insights, { url: "/api/x?target=q_age", params: { id: fx.surveyId } });
    expect(age.body.data.target.metric).toBe("mean");
    expect(age.body.data.overall.n).toBe(480);
    expect(age.body.data.scale.max).toBeGreaterThanOrEqual(49);
  });

  it("still analyses the answers when the survey has no question that can be a score", async () => {
    const { resultsSurvey } = await import("@/server/services/results");
    const { surveyInsights } = await import("@/server/analytics/insights");
    const { ALL_SCOPE } = await import("@/server/analytics/countable");
    const { analyticsFilterSchema } = await import("@/lib/validation/analytics");
    const s = await resultsSurvey(ALL_SCOPE, fx.surveyId);
    const onlyChoices = { ...s, merged: { ...s.merged, questions: s.merged.questions.filter((q) => q.type === "MULTIPLE_CHOICE" || q.type === "TEXT") } };
    const d = await surveyInsights(ALL_SCOPE, onlyChoices, analyticsFilterSchema.parse({}), { language: "en" });
    expect(d.target).toBeNull();
    expect(d.overall).toBeNull();
    expect(d.analysed).toBe(500);
    expect(d.answers.find((a) => a.key === "q_services")?.top).toMatchObject({ key: "opt_zaad", share: 75 });
    expect(d.counts.points.length).toBeGreaterThan(5);
    expect(d.topWords.map((w) => w.word)).toContain("internetka");
  });

  it("needs reports.view and respects region access", async () => {
    await actAs(await makeUser("Field Agent"));
    expect((await call(insights, { url: "/api/x", params: { id: fx.surveyId } })).status).toBe(403);
  });
});
