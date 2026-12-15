import { phoneHash, readPhone } from "@/server/security/crypto/field-crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as info } from "@/app/api/public/s/[token]/route";
import { POST as start } from "@/app/api/public/s/[token]/start/route";
import { GET as resume } from "@/app/api/public/s/[token]/resume/route";
import { POST as answer } from "@/app/api/public/s/[token]/answer/route";
import { POST as back } from "@/app/api/public/s/[token]/back/route";
import { db } from "@/server/db";
import { actAs, call, makeUser, resetRateLimits } from "../helpers";
import { liveSurvey } from "../live-survey";

/** A tiny cookie jar so calls act like one browser. */
function browser(ip = `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`) {
  const jar = new Map<string, string>();
  return async (handler: unknown, token: string, options: { method?: string; body?: unknown; query?: string } = {}) => {
    const res = await call(handler, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      url: `/api/public/s/${token}${options.query ?? ""}`,
      body: options.body,
      params: { token },
      headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), "x-forwarded-for": ip, "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1" },
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const [k, v] = pair.split("=");
      if (v) jar.set(k, v);
      else jar.delete(k);
    }
    return res;
  };
}

async function linkOf(surveyId: string) {
  return db.shareLink.findFirstOrThrow({ where: { surveyId, source: "DEFAULT" } });
}

const pageAll = { q_network: "opt_good", q_services: ["opt_zaad"], q_comment: "", q_age: 30, q_rating: 4, q_nps: 9, q_again: "yes" };

describe("public survey API", () => {
  beforeEach(() => resetRateLimits());

  it("publishing creates the default link; info counts one visit per device per day", async () => {
    const surveyId = await liveSurvey();
    const link = await linkOf(surveyId);
    const b = browser();
    const res = await b(info, link.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ title: expect.any(String), block: null, resume: false, language: "en" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    await b(info, link.token);
    expect((await db.shareLink.findUniqueOrThrow({ where: { id: link.id } })).visits).toBe(1);
    await browser()(info, link.token);
    expect((await db.shareLink.findUniqueOrThrow({ where: { id: link.id } })).visits).toBe(2);
  });

  it("start → answer → end, with device details and a hashed IP", async () => {
    const surveyId = await liveSurvey();
    const link = await linkOf(surveyId);
    const b = browser("203.0.113.9");
    const s = await b(start, link.token, { body: {} });
    expect(s.status).toBe(200);
    expect(s.body.data.type).toBe("page");
    expect(s.body.data.responseId).toBeDefined();
    expect(s.body.data.resumeToken).toBeUndefined(); // only in the HTTP-only cookie

    const r = await db.response.findUniqueOrThrow({ where: { id: s.body.data.responseId } });
    expect(r).toMatchObject({ deviceType: "mobile", channel: "WEB", language: "en", shareLinkId: link.id });
    expect(r.browser).toMatch(/Safari/);
    expect(r.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(r.ipHash).not.toContain("203.0.113.9");

    const done = await b(answer, link.token, { body: { startKey: s.body.data.startKey, values: pageAll } });
    expect(done.status).toBe(200);
    expect(done.body.data.type).toBe("end");
    expect((await db.shareLink.findUniqueOrThrow({ where: { id: link.id } }))).toMatchObject({ starts: 1, completes: 1 });

    // Same browser again: already completed.
    const again = await b(start, link.token, { body: {} });
    expect(again.body.data).toMatchObject({ type: "blocked", reason: "already_completed" });
  });

  it("answer/back need the resume cookie, not a response id", async () => {
    const surveyId = await liveSurvey({ pages: true });
    const link = await linkOf(surveyId);
    const owner = browser();
    const s = await owner(start, link.token, { body: {} });
    const stranger = browser();
    const res = await stranger(answer, link.token, { body: { startKey: s.body.data.startKey, values: { q_network: "opt_poor" } } });
    expect(res.status).toBe(404);

    const p2 = await owner(answer, link.token, { body: { startKey: "q_network", values: { q_network: "opt_poor" } } });
    expect(p2.body.data.startKey).toBe("q_rating");
    const b1 = await owner(back, link.token, { body: {} });
    expect(b1.body.data.startKey).toBe("q_network");
    expect(b1.body.data.previous).toEqual({ q_network: "opt_poor" });

    // Resume after closing the tab.
    const r = await owner(resume, link.token);
    expect(r.body.data.startKey).toBe("q_network");
    expect((await owner(info, link.token)).body.data.resume).toBe(true);
  });

  it("422 with English messages; 409 for a stale page", async () => {
    const surveyId = await liveSurvey({ pages: true });
    const link = await linkOf(surveyId);
    const b = browser();
    await b(start, link.token, { body: {} });
    const bad = await b(answer, link.token, { body: { startKey: "q_network", values: {} } });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.q_network).toEqual(["Please answer this question."]);
    const stale = await b(answer, link.token, { body: { startKey: "q_nps", values: { q_nps: 3 } } });
    expect(stale.status).toBe(409);
  });

  it("respondent details: required region and a Telesom phone", async () => {
    const surveyId = await liveSurvey();
    await db.survey.update({ where: { id: surveyId }, data: { askRegion: "REQUIRED", askPhone: "OPTIONAL" } });
    const link = await linkOf(surveyId);
    const b = browser();
    const res = await b(start, link.token, { body: { phone: "+252 61 1234567" } });
    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual({ regionId: ["This field is required."], phone: ["Enter a Telesom number, e.g. 63 4000 123."] });
    const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const ok = await b(start, link.token, { body: { phone: "+252 63 4000123", regionId: region.id } });
    expect(ok.status).toBe(200);
    const saved = await db.response.findUniqueOrThrow({ where: { id: ok.body.data.responseId } });
    expect(saved).toMatchObject({ regionId: region.id, phoneLast4: "0123", phoneHash: phoneHash("0634000123") });
    // Stored encrypted only (Phase 7 §5.2).
    expect(saved.phoneEnc).toMatch(/^k\d+:/);
    expect(saved.phoneEnc).not.toContain("4000123");
    expect(readPhone(saved)).toBe("+252634000123");
  });

  it("a consent text must be agreed to before starting", async () => {
    const surveyId = await liveSurvey();
    const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    await db.surveyVersionText.updateMany({ where: { versionId: survey.currentVersionId! }, data: { consent: "Waan ogolahay." } });
    // (Set before anything loads the published version, which is then cached.)
    const link = await linkOf(surveyId);
    const no = await browser()(start, link.token, { body: {} });
    expect(no.status).toBe(422);
    expect(no.body.errors.consent).toEqual(["Please agree to continue."]);
    expect((await browser()(start, link.token, { body: { consent: true } })).status).toBe(200);
  });

  it("blocks: unknown token, link switched off, paused survey", async () => {
    expect((await browser()(info, "nope123")).status).toBe(404);
    const surveyId = await liveSurvey();
    const link = await linkOf(surveyId);
    await db.shareLink.update({ where: { id: link.id }, data: { isActive: false } });
    const off = await browser()(info, link.token);
    expect(off.body.data.block).toMatchObject({ reason: "link_inactive", message: "This survey link is no longer active." });
    await db.shareLink.update({ where: { id: link.id }, data: { isActive: true } });
    await db.survey.update({ where: { id: surveyId }, data: { status: "PAUSED" } });
    expect((await browser()(info, link.token)).body.data.block.reason).toBe("paused");
    expect((await browser()(start, link.token, { body: {} })).body.data).toMatchObject({ type: "blocked", reason: "paused" });
  });

  it("test mode (?test=1) needs surveys.view; test responses count nothing and visits aren't recorded", async () => {
    const surveyId = await liveSurvey();
    const link = await linkOf(surveyId);
    await actAs(null);
    const anon = await browser()(start, link.token, { body: {}, query: "?test=1" });
    expect(anon.body.data.isTest).toBe(false);

    await actAs(await makeUser("Survey Manager"));
    const b = browser();
    await b(info, link.token, { query: "?test=1" });
    const s = await b(start, link.token, { body: {}, query: "?test=1" });
    expect(s.body.data.isTest).toBe(true);
    await b(answer, link.token, { body: { startKey: s.body.data.startKey, values: pageAll } });
    const l = await db.shareLink.findUniqueOrThrow({ where: { id: link.id } });
    expect(l.completes).toBe(0);
    expect(l.visits).toBe(0);
  });

  it("rate limit: 10 starts per hour per IP per survey", async () => {
    const surveyId = await liveSurvey();
    await db.survey.update({ where: { id: surveyId }, data: { allowMultipleAnswers: true } });
    const link = await linkOf(surveyId);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await browser("198.51.100.7")(start, link.token, { body: {} })).status);
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
