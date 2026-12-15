import { beforeAll, describe, expect, it } from "vitest";
import { GET as summaryRoute } from "@/app/api/surveys/[id]/results/summary/route";
import { GET as questionsRoute } from "@/app/api/surveys/[id]/results/questions/route";
import { POST as crosstabRoute } from "@/app/api/surveys/[id]/results/crosstab/route";
import { POST as compareRoute } from "@/app/api/surveys/[id]/results/compare/route";
import { GET as textRoute } from "@/app/api/surveys/[id]/results/text/[key]/route";
import { GET as wordsRoute } from "@/app/api/surveys/[id]/results/text/[key]/words/route";
import type { QuestionResult } from "@/lib/analytics-types";
import { db } from "@/server/db";
import { actAs, call, makeUser } from "../helpers";
import { analyticsFixture } from "../analytics-fixture";

process.env.ANALYTICS_CACHE = "off";

let fx: Awaited<ReturnType<typeof analyticsFixture>>;
const questions = async (query = "") => {
  const res = await call(questionsRoute, { url: `/api/x?${query}`, params: { id: fx.surveyId } });
  expect(res.status).toBe(200);
  return Object.fromEntries((res.body.data as QuestionResult[]).map((q) => [q.key, q]));
};
const opt = (q: QuestionResult, key: string) => q.options!.find((o) => o.key === key)!;

describe("survey results", () => {
  beforeAll(async () => {
    fx = await analyticsFixture();
  });

  it("every question matches the hand-calculated numbers; non-counted responses never leak", async () => {
    const q = await questions();
    expect(q.q_network).toMatchObject({ answered: 500, skipped: 0, smallSample: false });
    expect([opt(q.q_network, "opt_good").count, opt(q.q_network, "opt_ok").count, opt(q.q_network, "opt_poor").count]).toEqual([300, 100, 100]);
    expect(opt(q.q_network, "opt_good").pct).toBe(60);
    // Multiple choice: % of respondents (totals above 100%).
    expect([opt(q.q_services, "opt_zaad").count, opt(q.q_services, "opt_data").count]).toEqual([375, 250]);
    expect([opt(q.q_services, "opt_zaad").pct, opt(q.q_services, "opt_data").pct]).toEqual([75, 50]);
    expect(q.q_rating).toMatchObject({ average: 3, csat: 40, answered: 500 });
    expect(q.q_rating.distribution!.map((d) => d.count)).toEqual([100, 100, 100, 100, 100]);
    expect(q.q_nps.nps).toMatchObject({ score: -46, promoters: 90, detractors: 320, passives: 90, n: 500 });
    expect(q.q_age).toMatchObject({ answered: 480, skipped: 20, min: 20, max: 49 });
    expect(q.q_comment).toMatchObject({ answered: 10, skipped: 490, smallSample: true });
    expect(q.q_comment.latestTexts).toHaveLength(5);
    expect([opt(q.q_again, "yes").count, opt(q.q_again, "no").count]).toEqual([167, 333]);
  });

  it("summary KPIs: completed, started, rate, median, flagged and scores", async () => {
    const res = await call(summaryRoute, { url: "/api/x", params: { id: fx.surveyId } });
    expect(res.status).toBe(200);
    const s = res.body.data;
    // Started = 500 counted + 5 rejected + 5 in progress (tests and deleted never count).
    expect(s).toMatchObject({ completed: 500, started: 510, completionRate: 98, flagged: 5, medianSeconds: 90 });
    expect(s.nps).toMatchObject({ key: "q_nps", score: -46 });
    expect(s.csat).toMatchObject({ key: "q_rating", value: 40, average: 3 });
    expect(s.byRegion).toEqual([{ label: "Maroodijeex", count: 250 }, { label: "Togdheer", count: 250 }]);
    expect(s.bySource).toEqual([{ label: "DEFAULT", count: 500 }]);
    expect(s.overTime.reduce((a: number, p: { count: number }) => a + p.count, 0)).toBe(500);
    expect(s.findings.join(" ")).toMatch(/NPS is -46 from 500 answers/);
    expect(s.findings.join(" ")).toMatch(/60% answered “Good”/);
  });

  it("Exclude flagged and Include partial answers", async () => {
    const flagged = await questions("excludeFlagged=1");
    expect(flagged.q_network.answered).toBe(495);
    const partial = await questions("includePartial=1");
    expect(opt(partial.q_network, "opt_poor").count).toBe(105);
    expect(partial.q_network.answered).toBe(505);
    // KPIs never include partial answers.
    const s = await call(summaryRoute, { url: "/api/x?includePartial=1", params: { id: fx.surveyId } });
    expect(s.body.data.completed).toBe(500);
    expect(s.body.data.nps.n).toBe(500);
  });

  it("filters: region, customer type and language", async () => {
    const mj = await questions(`regionIds=${fx.mj.id}`);
    expect(mj.q_network.answered).toBe(250);
    const postpaid = await questions("customerType=postpaid");
    expect(postpaid.q_network.answered).toBe(125);
    const en = await questions("language=en");
    expect(en.q_network.answered).toBe(100);
  });

  it("region scope: a Togdheer-only user sees only Togdheer numbers", async () => {
    const me = await makeUser("Survey Manager");
    await db.user.update({ where: { id: me.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.tg.id }] } } });
    // The survey targets all regions, so the scoped user can open it.
    await actAs(me);
    const q = await questions();
    expect(q.q_network.answered).toBe(250);
    const s = await call(summaryRoute, { url: "/api/x", params: { id: fx.surveyId } });
    expect(s.body.data).toMatchObject({ completed: 250, flagged: 5 });
    expect(s.body.data.byRegion).toEqual([{ label: "Togdheer", count: 250 }]);
    await actAs(await makeUser("Survey Manager"));
  });

  it("cross-tab totals equal the question totals; NPS rows fold into groups", async () => {
    const res = await call(crosstabRoute, { method: "POST", params: { id: fx.surveyId }, body: { rowKey: "q_network", column: { kind: "field", field: "region" } } });
    expect(res.status).toBe(200);
    const x = res.body.data;
    expect(x.columns.map((c: { label: string }) => c.label)).toEqual(["Maroodijeex", "Togdheer"]);
    expect(x.rowTotals).toEqual([300, 100, 100]);
    expect(x.columnTotals).toEqual([250, 250]);
    expect(x.total).toBe(500);
    // i%10<6 → good; even i are Maroodijeex: i%10 in {0,2,4} → 150.
    expect(x.counts[0]).toEqual([150, 150]);

    const nps = await call(crosstabRoute, { method: "POST", params: { id: fx.surveyId }, body: { rowKey: "q_nps", column: { kind: "question", key: "q_again" } } });
    expect(nps.body.data.rows.map((r: { key: string }) => r.key)).toEqual(["promoters", "passives", "detractors"]);
    expect(nps.body.data.rowTotals).toEqual([90, 90, 320]);
    expect(nps.body.data.scoreRow.label).toBe("NPS");

    const multi = await call(crosstabRoute, { method: "POST", params: { id: fx.surveyId }, body: { rowKey: "q_services", column: { kind: "field", field: "customerType" } } });
    expect(multi.body.data.multi).toBe(true);
    expect(multi.body.data.total).toBe(500); // respondents

    const bad = await call(crosstabRoute, { method: "POST", params: { id: fx.surveyId }, body: { rowKey: "q_comment", column: { kind: "field", field: "region" } } });
    expect(bad.status).toBe(422);
  });

  it("compare two regions", async () => {
    const res = await call(compareRoute, {
      method: "POST",
      params: { id: fx.surveyId },
      body: { by: "region", a: { value: fx.mj.id }, b: { value: fx.tg.id } },
    });
    expect(res.status).toBe(200);
    const { a, b } = res.body.data;
    expect([a.label, a.completed, b.label, b.completed]).toEqual(["Maroodijeex", 250, "Togdheer", 250]);
    const qa = a.questions.find((q: QuestionResult) => q.key === "q_rating");
    // Even i → rating 1,3,5 alternate… Maroodijeex ratings: i%5+1 for even i, all values equally (50 each).
    expect(qa.answered).toBe(250);
  });

  it("text answers and top words", async () => {
    const list = await call(textRoute, { url: "/api/x?search=gaabis", params: { id: fx.surveyId, key: "q_comment" } });
    expect(list.body.meta.total).toBe(10);
    expect(list.body.data[0]).toMatchObject({ text: "Internetka waa gaabis", ref: expect.stringMatching(/^R-/) });
    const words = await call(wordsRoute, { url: "/api/x", params: { id: fx.surveyId, key: "q_comment" } });
    expect(words.body.data).toEqual([{ word: "gaabis", count: 10 }, { word: "internetka", count: 10 }]);
    const byWord = await call(textRoute, { url: "/api/x?word=gaabis", params: { id: fx.surveyId, key: "q_comment" } });
    expect(byWord.body.meta.total).toBe(10);
  });

  it("answers from two versions with different options are combined by key", async () => {
    const { liveSurvey } = await import("../live-survey");
    const draftRoute = await import("@/app/api/surveys/[id]/draft/route");
    const { POST: publish } = await import("@/app/api/surveys/[id]/publish/route");
    const { startResponse, submitPage } = await import("@/server/services/response-recorder");
    const surveyId = await liveSurvey({ settings: { allowMultipleAnswers: true } });
    const answerAll = async (network: string) => {
      const step = (await startResponse({ surveyId, channel: "WEB", respondent: {} })) as import("@/server/services/response-recorder").PageStep;
      await submitPage(step.responseId, step.startKey, { q_network: network, q_services: ["opt_zaad"], q_age: 30, q_rating: 4, q_nps: 9, q_again: "yes" });
    };
    await answerAll("opt_good");
    // Version 2 adds "Fiber" to q_network.
    await call(draftRoute.POST, { method: "POST", params: { id: surveyId } });
    const d = (await call(draftRoute.GET, { params: { id: surveyId } })).body.data;
    d.questions[0].options.push({ key: "opt_fiber", value: "fiber", isOther: false, labels: { so: "Fiber", en: "Fiber" } });
    await call(draftRoute.PUT, { method: "PUT", params: { id: surveyId }, body: { revision: d.revision, texts: d.texts, questions: d.questions } });
    expect((await call(publish, { method: "POST", params: { id: surveyId }, body: { changeNote: "Fiber" } })).status).toBe(200);
    await answerAll("opt_fiber");
    await answerAll("opt_good");

    const res = await call(questionsRoute, { url: "/api/x", params: { id: surveyId } });
    const q = (res.body.data as QuestionResult[]).find((x) => x.key === "q_network")!;
    expect(q.answered).toBe(3);
    expect(q.options!.map((o) => [o.key, o.count])).toEqual([["opt_good", 2], ["opt_ok", 0], ["opt_poor", 0], ["opt_fiber", 1]]);
    expect(q.optionChange).toEqual({ version: 2, missingInOlder: ["Fiber"] });
  });

  it("needs reports.view", async () => {
    await actAs(await makeUser("Field Agent"));
    expect((await call(questionsRoute, { url: "/api/x", params: { id: fx.surveyId } })).status).toBe(403);
    await actAs(await makeUser("Survey Manager"));
  });
});
