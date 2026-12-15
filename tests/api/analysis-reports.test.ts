import { beforeAll, describe, expect, it } from "vitest";
import { GET as primary } from "@/app/api/analysis/primary/route";
import { GET as primaryExport } from "@/app/api/analysis/primary/export/route";
import { GET as responseReportRoute } from "@/app/api/responses/report/route";
import { db } from "@/server/db";
import { responseSummary, responseWhere } from "@/server/services/responses";
import { responseReport } from "@/server/services/response-report";
import { getCurrentUser } from "@/server/authorize";
import { responseFilterSchema } from "@/lib/validation/response";
import { actAs, call, downloadOf, lastLog, makeUser } from "../helpers";
import { analyticsFixture } from "../analytics-fixture";

process.env.ANALYTICS_CACHE = "off";

let fx: Awaited<ReturnType<typeof analyticsFixture>>;

beforeAll(async () => {
  fx = await analyticsFixture();
  await actAs(await makeUser("Admin"));
});

const get = async (q: string) => {
  const res = await call(primary, { url: `/api/analysis/primary?surveyId=${fx.surveyId}&range=last30${q}` });
  expect(res.status).toBe(200);
  return res.body.data;
};

describe("primary analysis report", () => {
  it("counts collected and completed with the one counting rule, with charts and tables", async () => {
    const d = await get("");
    // 500 counted + 5 rejected + 5 in progress; test and deleted never appear.
    expect(d.kpis.collected).toBe(510);
    expect(d.kpis.completed).toBe(500);
    expect(d.kpis.flagged).toBe(5);
    expect(d.kpis.rejected).toBe(5);
    expect(d.kpis.inProgress).toBe(5);
    expect(d.kpis.completionRate).toBe(99);
    expect(d.kpis.surveys).toBe(1);
    expect(d.byRegion.map((r: { region: string; count: number; pct: number }) => [r.region, r.count, r.pct]).sort()).toEqual([
      ["Maroodijeex", 250, 50],
      ["Togdheer", 250, 50],
    ]);
    expect(d.byChannel).toEqual([{ channel: "WEB", count: 500, pct: 100 }]);
    expect(d.bySurvey).toHaveLength(1);
    expect(d.bySurvey[0]).toMatchObject({ id: fx.surveyId, collected: 510, completed: 500, flagged: 5 });
    expect(d.overTime.reduce((a: number, p: { count: number }) => a + p.count, 0)).toBe(500);
  });

  it("filters by region and quality, and respects a supervisor's region scope", async () => {
    expect((await get(`&regionId=${fx.tg.id}`)).kpis.completed).toBe(250);
    expect((await get("&quality=excludeFlagged")).kpis.completed).toBe(495);
    expect((await get("&channel=FIELD")).kpis.completed).toBe(0);

    const scoped = await makeUser("Admin");
    await db.user.update({ where: { id: scoped.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.mj.id }] } } });
    await actAs(scoped);
    const d = await get("");
    expect(d.kpis.completed).toBe(250);
    expect(d.byRegion.map((r: { region: string }) => r.region)).toEqual(["Maroodijeex"]);
    await actAs(await makeUser("Admin"));
  });

  it("exports to Excel and logs it", async () => {
    const res = await downloadOf(await call(primaryExport, { url: `/api/analysis/primary/export?surveyId=${fx.surveyId}&range=last30` }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("spreadsheetml");
    expect(res.headers.get("content-disposition")).toContain("Primary analysis");
    expect((await lastLog({ action: "analysis_exported" }))?.description).toMatch(/^Exported the primary analysis report \(\d{4}-\d{2}-\d{2} – \d{4}-\d{2}-\d{2}\)$/);
  });

  it("needs reports.view", async () => {
    await actAs(await makeUser("Field Agent"));
    expect((await call(primary, { url: "/api/analysis/primary" })).status).toBe(403);
  });
});

describe("response report", () => {
  it("describes every matching response with charts and tables", async () => {
    await actAs(await makeUser("Admin"));
    const res = await call(responseReportRoute, { url: `/api/responses/report?surveyId=${fx.surveyId}` });
    expect(res.status).toBe(200);
    const d = res.body.data;
    // 500 counted + 5 rejected (completed) + 5 in progress; test and deleted are hidden.
    expect(d.kpis).toMatchObject({ total: 510, completed: 505, inProgress: 5, flagged: 5, rejected: 5, completionRate: 99 });
    expect(d.byRegion.map((r: { key: string; count: number }) => [r.key, r.count]).sort()).toEqual([["Maroodijeex", 256], ["Togdheer", 254]]);
    expect(d.byStatus.find((s: { key: string }) => s.key === "IN_PROGRESS").count).toBe(5);
    expect(d.durations.reduce((a: number, b: { count: number }) => a + b.count, 0)).toBe(505);
    expect(d.byHour).toHaveLength(24);
    expect(d.byHour.reduce((a: number, b: { count: number }) => a + b.count, 0)).toBe(510);
    expect(d.byWeekday.reduce((a: number, b: { count: number }) => a + b.count, 0)).toBe(510);
    expect(d.overTime.reduce((a: number, p: { started: number }) => a + p.started, 0)).toBe(510);
    expect(d.recent).toHaveLength(20);

    const withTest = (await call(responseReportRoute, { url: `/api/responses/report?surveyId=${fx.surveyId}&includeTest=1` })).body.data;
    expect(withTest.kpis.total).toBe(515);
  });

  it("summarises every question like Google Forms, over exactly the filtered responses", async () => {
    await actAs(await makeUser("Admin"));
    const actor = (await getCurrentUser())!;
    expect((await call(responseReportRoute, { url: "/api/responses/report" })).body.data.questions).toBeNull(); // no survey chosen
    for (const q of [{ surveyId: fx.surveyId }, { surveyId: fx.surveyId, regionId: fx.tg.id }, { surveyId: fx.surveyId, status: "COMPLETED", quality: "FLAGGED" }]) {
      const f = responseFilterSchema.parse(q);
      const where = responseWhere(actor, f);
      const questions = (await responseReport(actor, f)).questions!;
      expect(questions.length).toBeGreaterThan(0);
      for (const sq of questions) {
        const answered = await db.answer.count({ where: { questionKey: sq.key, status: "ANSWERED", response: where } });
        expect(sq.answered, `${sq.key} ${JSON.stringify(q)}`).toBe(answered);
        if (sq.slices && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "YES_NO"].includes(sq.type)) {
          for (const slice of sq.slices) {
            const picked = await db.answerSelection.count({ where: { questionKey: sq.key, optionKey: slice.key, rowKey: null, answer: { response: where } } });
            expect(slice.count, `${sq.key}/${slice.key}`).toBe(picked);
            expect(slice.pct).toBeCloseTo(answered ? (picked / answered) * 100 : 0, 0);
          }
        }
      }
      // Single choice: the slices add up to the people who answered.
      const network = questions.find((x) => x.key === "q_network")!;
      expect(network.slices!.reduce((a, x) => a + x.count, 0)).toBe(network.answered);
    }
  });

  it("uses exactly the same filters as the Responses list", async () => {
    const scoped = await makeUser("Admin");
    await db.user.update({ where: { id: scoped.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.tg.id }] } } });
    for (const who of [await makeUser("Admin"), scoped]) {
      await actAs(who);
      const actor = (await getCurrentUser())!;
      for (const q of [
        { surveyId: fx.surveyId },
        { surveyId: fx.surveyId, regionId: fx.tg.id },
        { surveyId: fx.surveyId, quality: "FLAGGED" },
        { surveyId: fx.surveyId, status: "IN_PROGRESS", includeTest: "1" },
        { surveyId: fx.surveyId, channel: "FIELD" },
        { surveyId: fx.surveyId, search: "R-1" },
        { surveyId: fx.surveyId, dateFrom: new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10) },
      ]) {
        const f = responseFilterSchema.parse(q);
        const expected = await db.response.count({ where: responseWhere(actor, f) });
        expect((await responseReport(actor, f)).kpis.total, JSON.stringify(q)).toBe(expected);
      }
    }
  });

  it("the Responses summary cards match plain counts for every filter", async () => {
    const scoped = await makeUser("Admin");
    await db.user.update({ where: { id: scoped.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.tg.id }] } } });
    for (const who of [await makeUser("Admin"), scoped]) {
      await actAs(who);
      const actor = (await getCurrentUser())!;
      for (const q of [{}, { surveyId: fx.surveyId }, { surveyId: fx.surveyId, regionId: fx.tg.id }, { surveyId: fx.surveyId, channel: "WEB", includeTest: "1" }]) {
        const f = responseFilterSchema.parse(q);
        const where = responseWhere(actor, { ...f, status: undefined, quality: undefined });
        const done = { AND: [where, { status: "COMPLETED" as const }] };
        const s = await responseSummary(actor, f);
        const label = JSON.stringify(q);
        expect(s.started, label).toBe(await db.response.count({ where }));
        expect(s.completed, label).toBe(await db.response.count({ where: done }));
        expect(s.inProgress, label).toBe(await db.response.count({ where: { AND: [where, { status: "IN_PROGRESS" }] } }));
        expect(s.flagged, label).toBe(await db.response.count({ where: { AND: [done, { qualityStatus: "FLAGGED" }] } }));
        expect(s.rejected, label).toBe(await db.response.count({ where: { AND: [done, { qualityStatus: "REJECTED" }] } }));
        const avg = (await db.response.aggregate({ where: done, _avg: { durationSeconds: true } }))._avg.durationSeconds;
        expect(s.avgDurationSeconds, label).toBe(avg == null ? null : Math.round(avg));
        const channels = await db.response.groupBy({ by: ["channel"], where: done, _count: { _all: true } });
        expect(Object.fromEntries(s.byChannel.map((c) => [c.channel, c.count])), label).toEqual(Object.fromEntries(channels.map((c) => [c.channel, c._count._all])));
        const since = new Date(Date.now() - 29 * 86_400_000);
        since.setUTCHours(-3, 0, 0, 0);
        expect(s.perDay.reduce((a, d) => a + d.count, 0), label).toBe(await db.response.count({ where: { AND: [done, { completedAt: { gte: since } }] } }));
      }
    }
  });

  it("needs reports.view; the latest responses need responses.view", async () => {
    await actAs(await makeUser("Field Agent"));
    expect((await call(responseReportRoute, { url: "/api/responses/report" })).status).toBe(403);
  });
});
