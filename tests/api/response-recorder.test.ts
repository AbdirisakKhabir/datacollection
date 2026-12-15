import { describe, expect, it } from "vitest";
import * as draftRoute from "@/app/api/surveys/[id]/draft/route";
import { POST as publish } from "@/app/api/surveys/[id]/publish/route";
import { db } from "@/server/db";
import { runStatusCron } from "@/server/services/survey-publishing";
import { completeResponse, goBack, startResponse, submitPage, type PageStep } from "@/server/services/response-recorder";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { liveSurvey } from "../live-survey";

const all = { q_network: "opt_good", q_services: ["opt_zaad"], q_comment: "Fiican", q_age: 30, q_rating: 4, q_nps: 9, q_again: "yes" };

async function start(surveyId: string, extra: Partial<Parameters<typeof startResponse>[0]> = {}) {
  const step = await startResponse({
    surveyId,
    channel: "WEB",
    respondent: {},
    device: { deviceId: `dev-${Math.random().toString(36).slice(2, 10)}`, ipHash: "a".repeat(64) },
    ...extra,
  });
  return step;
}

/** Answers every page with `values` until the end. */
async function finish(first: PageStep, values: Record<string, unknown> = all) {
  let step: Awaited<ReturnType<typeof submitPage>> = first;
  for (let i = 0; i < 10 && step.type === "page"; i++) {
    const page = step as PageStep;
    const keys = page.definition.questions.filter((q) => q.texts && Object.keys(q.texts).length).map((q) => q.key);
    step = await submitPage(page.responseId, page.startKey, Object.fromEntries(keys.map((k) => [k, values[k as keyof typeof values]])));
  }
  return step;
}

describe("response recorder", () => {
  it("records a full response following the skip logic, on pages", async () => {
    const surveyId = await liveSurvey({ pages: true });
    const first = (await start(surveyId)) as PageStep;
    expect(first.type).toBe("page");
    expect(first.page).toBe(0);
    expect(first.pageCount).toBe(3);

    // Poor → jumps to q_rating (page 2), skipping q_services/q_comment/q_age.
    const p2 = (await submitPage(first.responseId, first.startKey, { q_network: "opt_poor" })) as PageStep;
    expect(p2.startKey).toBe("q_rating");
    const end = await finish(p2);
    expect(end.type).toBe("end");

    const r = await db.response.findUniqueOrThrow({ where: { id: first.responseId }, include: { answers: true } });
    expect(r.status).toBe("COMPLETED");
    expect(r.path).toEqual(["q_network", "q_rating", "q_nps", "q_again"]);
    expect(r.answers.find((a) => a.questionKey === "q_network")?.valueOptions).toEqual(["opt_poor"]);
    expect(r.durationSeconds).not.toBeNull();
    const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    expect(survey.completedCount).toBe(1);
  });

  it("rejects a page that isn't the current one (409) and invalid answers (422)", async () => {
    const surveyId = await liveSurvey({ pages: true });
    const first = (await start(surveyId)) as PageStep;
    await expect(submitPage(first.responseId, "q_nps", { q_nps: 5 })).rejects.toMatchObject({ status: 409 });
    await expect(submitPage(first.responseId, first.startKey, { q_network: "nope" })).rejects.toMatchObject({ status: 422 });
    await expect(submitPage(first.responseId, first.startKey, { q_network: "opt_good", q_services: [] })).rejects.toMatchObject({
      status: 422,
      errors: { q_services: ["Please answer this question."] },
    });
  });

  it("Back then a different answer removes the later answers", async () => {
    const surveyId = await liveSurvey({ pages: true });
    const first = (await start(surveyId)) as PageStep;
    const p2 = (await submitPage(first.responseId, first.startKey, { q_network: "opt_good", q_services: ["opt_data"], q_comment: "" })) as PageStep;
    expect(p2.startKey).toBe("q_age");
    await submitPage(p2.responseId, p2.startKey, { q_age: 40, q_rating: 2 });

    const back1 = (await goBack(first.responseId)) as PageStep;
    expect(back1.startKey).toBe("q_age");
    expect(back1.previous).toEqual({ q_age: 40, q_rating: 2 });
    const back2 = (await goBack(first.responseId)) as PageStep;
    expect(back2.startKey).toBe("q_network");

    // Now Poor: the q_services / q_age answers must disappear.
    await submitPage(first.responseId, "q_network", { q_network: "opt_poor" });
    const keys = (await db.answer.findMany({ where: { responseId: first.responseId } })).map((a) => a.questionKey);
    expect(keys).toEqual(["q_network"]);
  });

  it("blocks: already completed on this device, paused, closed, limit reached", async () => {
    const surveyId = await liveSurvey();
    const deviceId = "dev-same-device-1";
    const first = (await start(surveyId, { device: { deviceId } })) as PageStep;
    await finish(first);
    expect(await start(surveyId, { device: { deviceId } })).toMatchObject({ type: "blocked", reason: "already_completed" });

    await db.survey.update({ where: { id: surveyId }, data: { status: "PAUSED" } });
    expect(await start(surveyId)).toMatchObject({ type: "blocked", reason: "paused", message: "This survey is paused for now. Please try again later." });
    await db.survey.update({ where: { id: surveyId }, data: { status: "CLOSED" } });
    expect(await start(surveyId)).toMatchObject({ reason: "ended", message: "This survey has ended. Thank you for your interest." });
  });

  it("the last quota place goes to only one of two responses finishing together", async () => {
    const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const surveyId = await liveSurvey({
      settings: { regionTarget: "SELECTED", regionIds: [region.id], quotas: [{ regionId: region.id, target: 1 }] },
    });
    await db.survey.update({ where: { id: surveyId }, data: { askRegion: "REQUIRED" } });
    const a = (await start(surveyId, { respondent: { regionId: region.id } })) as PageStep;
    const b = (await start(surveyId, { respondent: { regionId: region.id } })) as PageStep;
    // Answer everything but don't complete: complete both at the same moment.
    for (const s of [a, b]) {
      await db.response.update({ where: { id: s.responseId }, data: { path: ["q_network"] } });
    }
    const [ra, rb] = await Promise.all([completeResponse(a.responseId), completeResponse(b.responseId)]);
    const kinds = [ra.type, rb.type].sort();
    expect(kinds).toEqual(["blocked", "end"]);
    const statuses = (await db.response.findMany({ where: { id: { in: [a.responseId, b.responseId] } } })).map((r) => r.status).sort();
    expect(statuses).toEqual(["COMPLETED", "SCREENED_OUT"]);
    expect((await db.surveyQuota.findFirstOrThrow({ where: { surveyId } })).achieved).toBe(1);
    // A new respondent from that region is now told the quota is full.
    expect(await start(surveyId, { respondent: { regionId: region.id } })).toMatchObject({ reason: "quota_full" });
  });

  it("reaching the response limit closes the survey automatically", async () => {
    const surveyId = await liveSurvey({ settings: { responseLimit: 1 } });
    const first = (await start(surveyId)) as PageStep;
    await finish(first);
    expect((await db.survey.findUniqueOrThrow({ where: { id: surveyId } })).status).toBe("CLOSED");
    expect((await lastLog({ subjectId: surveyId, action: "closed" }))?.description).toMatch(/closed automatically \(response limit of 1 reached\)/);
  });

  it("test responses change no counts", async () => {
    const surveyId = await liveSurvey({ settings: { responseLimit: 1 } });
    const first = (await start(surveyId, { isTest: true })) as PageStep;
    expect(first.isTest).toBe(true);
    await finish(first);
    const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    expect(survey.completedCount).toBe(0);
    expect(survey.status).toBe("LIVE");
  });

  it("a response stays on its version after a new version is published", async () => {
    const surveyId = await liveSurvey();
    const first = (await start(surveyId)) as PageStep;
    const v1 = (await db.response.findUniqueOrThrow({ where: { id: first.responseId } })).versionId;
    await actAs(await makeUser("Survey Manager"));
    await call(draftRoute.POST, { method: "POST", params: { id: surveyId } });
    const d = (await call(draftRoute.GET, { params: { id: surveyId } })).body.data;
    d.questions[0].texts.en.text = "New question?";
    await call(draftRoute.PUT, { method: "PUT", params: { id: surveyId }, body: { revision: d.revision, texts: d.texts, questions: d.questions } });
    await call(publish, { method: "POST", params: { id: surveyId }, body: { changeNote: "v2" } });

    expect(first.definition.versionId).toBe(v1);
    expect((await finish(first)).type).toBe("end");
    const r = await db.response.findUniqueOrThrow({ where: { id: first.responseId } });
    expect(r.versionId).toBe(v1);
    expect(r.status).toBe("COMPLETED");
  });

  it("quality checks flag a too-fast response; the cron marks old responses abandoned and they can still finish", async () => {
    const surveyId = await liveSurvey({ settings: { minCompletionSeconds: 600 } });
    const fast = (await start(surveyId)) as PageStep;
    await finish(fast);
    const flagged = await db.response.findUniqueOrThrow({ where: { id: fast.responseId }, include: { flags: true } });
    expect(flagged.qualityStatus).toBe("FLAGGED");
    expect(flagged.flags[0]).toMatchObject({ code: "TOO_FAST" });

    const slow = (await start(surveyId)) as PageStep;
    await db.response.update({ where: { id: slow.responseId }, data: { lastActivityAt: new Date(Date.now() - 48 * 3_600_000) } });
    await runStatusCron();
    expect((await db.response.findUniqueOrThrow({ where: { id: slow.responseId } })).status).toBe("ABANDONED");
    expect((await finish(slow)).type).toBe("end");
    expect((await db.response.findUniqueOrThrow({ where: { id: slow.responseId } })).status).toBe("COMPLETED");
  });
});
