import { beforeAll, describe, expect, it } from "vitest";
import * as surveysRoute from "@/app/api/surveys/route";
import * as surveyRoute from "@/app/api/surveys/[id]/route";
import * as draftRoute from "@/app/api/surveys/[id]/draft/route";
import { POST as duplicate } from "@/app/api/surveys/[id]/duplicate/route";
import { PATCH as settings } from "@/app/api/surveys/[id]/settings/route";
import { POST as validate } from "@/app/api/surveys/[id]/validate/route";
import { POST as publish } from "@/app/api/surveys/[id]/publish/route";
import { POST as unschedule } from "@/app/api/surveys/[id]/unschedule/route";
import { POST as pause } from "@/app/api/surveys/[id]/pause/route";
import { POST as resume } from "@/app/api/surveys/[id]/resume/route";
import { POST as close } from "@/app/api/surveys/[id]/close/route";
import { POST as reopen } from "@/app/api/surveys/[id]/reopen/route";
import { POST as archive } from "@/app/api/surveys/[id]/archive/route";
import { POST as restore } from "@/app/api/surveys/[id]/restore/route";
import { GET as versions } from "@/app/api/surveys/[id]/versions/route";
import { GET as compare } from "@/app/api/surveys/[id]/versions/compare/route";
import { POST as previewNext } from "@/app/api/surveys/[id]/preview/next/route";
import { POST as cron } from "@/app/api/cron/survey-status/route";
import { db } from "@/server/db";
import { runStatusCron } from "@/server/services/survey-publishing";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { sampleSurvey } from "../unit/survey-engine/fixtures";

type User = Awaited<ReturnType<typeof makeUser>>;
let manager: User;
let viewer: User;

beforeAll(async () => {
  manager = await makeUser("Survey Manager");
  viewer = await makeUser("Viewer");
});

const id = (surveyId: string) => ({ params: { id: surveyId } });

/** Creates a survey with the sample questions and returns its id. */
async function makeSurvey(opts: { channels?: string[]; title?: string } = {}) {
  await actAs(manager);
  const res = await call(surveysRoute.POST, {
    method: "POST",
    body: {
      title: opts.title ?? `Test ${Math.random().toString(36).slice(2, 7)}`,
      categoryId: "cat_network_quality",
      channels: opts.channels ?? ["WEB", "SMS"],
    },
  });
  expect(res.status).toBe(201);
  const surveyId = res.body.data.id as string;
  const draft = await call(draftRoute.GET, id(surveyId));
  const def = sampleSurvey();
  const saved = await call(draftRoute.PUT, {
    method: "PUT",
    ...id(surveyId),
    body: { revision: draft.body.data.revision, texts: def.texts, questions: def.questions },
  });
  expect(saved.status).toBe(200);
  return surveyId;
}

async function status(surveyId: string) {
  return (await db.survey.findUniqueOrThrow({ where: { id: surveyId } })).status;
}

describe("permissions", () => {
  it("every endpoint returns 403 without its permission", async () => {
    const surveyId = await makeSurvey();
    await actAs(viewer); // surveys.view only
    const denied = [
      [surveysRoute.POST, { method: "POST", body: {} }],
      [surveyRoute.PATCH, { method: "PATCH", body: {} }],
      [surveyRoute.DELETE, { method: "DELETE" }],
      [duplicate, { method: "POST" }],
      [settings, { method: "PATCH", body: {} }],
      [draftRoute.PUT, { method: "PUT", body: {} }],
      [draftRoute.POST, { method: "POST" }],
      [draftRoute.DELETE, { method: "DELETE" }],
      [publish, { method: "POST", body: {} }],
      [pause, { method: "POST" }],
      [archive, { method: "POST" }],
      [restore, { method: "POST" }],
    ] as const;
    for (const [handler, opts] of denied) {
      expect((await call(handler, { ...opts, ...id(surveyId) })).status).toBe(403);
    }
    expect((await call(surveyRoute.GET, id(surveyId))).status).toBe(200);
    expect((await call(validate, { method: "POST", ...id(surveyId) })).status).toBe(200);

    const roleless = await db.role.create({ data: { name: `No surveys ${Date.now()}` } });
    await actAs(await db.user.create({
      data: { name: "Nobody", email: `nobody-${Date.now()}@test.local`, passwordHash: "x", roleId: roleless.id, mustChangePassword: false },
    }));
    expect((await call(surveysRoute.GET)).status).toBe(403);
    expect((await call(surveyRoute.GET, id(surveyId))).status).toBe(403);
  });
});

describe("lifecycle", () => {
  it("publishes, pauses, resumes, closes, reopens, archives and restores", async () => {
    const surveyId = await makeSurvey();
    expect((await call(publish, { method: "POST", ...id(surveyId), body: {} })).body).toMatchObject({ versionNo: 1, status: "LIVE" });
    expect((await call(pause, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("PAUSED");
    expect((await call(resume, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect((await call(close, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("CLOSED");
    expect((await call(reopen, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("LIVE");
    expect((await call(archive, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("ARCHIVED");
    expect((await call(restore, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("LIVE");
    for (const action of ["published", "paused", "resumed", "closed", "reopened", "archived", "restored"]) {
      expect(await lastLog({ subjectId: surveyId, action })).not.toBeNull();
    }
  });

  it("publishing with a future start schedules it; cancelling goes back to draft", async () => {
    const surveyId = await makeSurvey();
    const s = await call(surveyRoute.GET, id(surveyId));
    await call(settings, {
      method: "PATCH",
      ...id(surveyId),
      body: { ...settingsBody(s.body.data), startAt: new Date(Date.now() + 86_400_000).toISOString() },
    });
    expect((await call(publish, { method: "POST", ...id(surveyId), body: {} })).body.status).toBe("SCHEDULED");
    expect((await lastLog({ subjectId: surveyId, action: "scheduled" }))?.description).toMatch(/to start/);
    expect((await call(unschedule, { method: "POST", ...id(surveyId) })).status).toBe(200);
    expect(await status(surveyId)).toBe("DRAFT");
  });

  it("any other change returns 409 with a clear message", async () => {
    const surveyId = await makeSurvey();
    for (const h of [pause, resume, close, reopen, unschedule, restore]) {
      expect((await call(h, { method: "POST", ...id(surveyId) })).status).toBe(409);
    }
    await call(publish, { method: "POST", ...id(surveyId), body: {} });
    await call(close, { method: "POST", ...id(surveyId) });
    const res = await call(pause, { method: "POST", ...id(surveyId) });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("A closed survey can't be paused.");
    await call(archive, { method: "POST", ...id(surveyId) });
    expect((await call(archive, { method: "POST", ...id(surveyId) })).status).toBe(409);
  });

  it("only never-published surveys can be deleted; published ones can be archived", async () => {
    const draftOnly = await makeSurvey();
    expect((await call(surveyRoute.DELETE, { method: "DELETE", ...id(draftOnly) })).status).toBe(200);
    expect(await db.survey.findUnique({ where: { id: draftOnly } })).toBeNull();

    const published = await makeSurvey();
    await call(publish, { method: "POST", ...id(published), body: {} });
    expect((await call(surveyRoute.DELETE, { method: "DELETE", ...id(published) })).status).toBe(409);
    expect((await call(archive, { method: "POST", ...id(published) })).status).toBe(200);
  });
});

describe("validation and publishing", () => {
  it("publish is refused with errors (422 + issues) and allowed with only warnings", async () => {
    const surveyId = await makeSurvey({ channels: ["WEB"] });
    const draft = await call(draftRoute.GET, id(surveyId));
    const broken = structuredClone(draft.body.data);
    broken.questions[0].texts.en.text = "";
    await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body: { revision: broken.revision, texts: broken.texts, questions: broken.questions } });
    const refused = await call(publish, { method: "POST", ...id(surveyId), body: {} });
    expect(refused.status).toBe(422);
    expect(refused.body.issues.errors[0]).toMatchObject({ code: "missing_text", questionKey: "q_network", language: "en" });

    // Fix it but remove the intro: only a warning remains.
    const fresh = (await call(draftRoute.GET, id(surveyId))).body.data;
    fresh.questions[0].texts.en.text = "Network?";
    await call(draftRoute.PUT, {
      method: "PUT",
      ...id(surveyId),
      body: { revision: fresh.revision, texts: { so: {}, en: {} }, questions: fresh.questions },
    });
    const v = await call(validate, { method: "POST", ...id(surveyId) });
    expect(v.body.errors).toEqual([]);
    expect(v.body.warnings.map((w: { code: string }) => w.code)).toContain("no_intro");
    expect((await call(publish, { method: "POST", ...id(surveyId), body: {} })).status).toBe(200);
  });

  it("a new version supersedes the old one and moves currentVersionId; published versions can't change", async () => {
    const surveyId = await makeSurvey();
    await call(publish, { method: "POST", ...id(surveyId), body: {} });
    const v1 = (await db.survey.findUniqueOrThrow({ where: { id: surveyId } })).currentVersionId!;

    // No draft any more: saving is refused.
    expect((await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body: { revision: 1, texts: {}, questions: [] } })).status).toBe(409);
    const { saveDraft } = await import("@/server/services/survey-drafts");
    const { getCurrentUser } = await import("@/server/authorize");
    await expect(saveDraft((await getCurrentUser())!, surveyId, { revision: 1, texts: {}, questions: [] })).rejects.toMatchObject({ status: 409 });

    // Edit survey: copies everything, keys stay the same.
    expect((await call(draftRoute.POST, { method: "POST", ...id(surveyId) })).body).toEqual({ versionNo: 2 });
    expect((await call(draftRoute.POST, { method: "POST", ...id(surveyId) })).status).toBe(409);
    const draft = (await call(draftRoute.GET, id(surveyId))).body.data;
    const original = sampleSurvey();
    expect(draft.questions.map((q: { key: string }) => q.key)).toEqual(original.questions.map((q) => q.key));
    expect(draft.questions[0].options).toEqual(original.questions[0].options.map((o) => ({ ...o, labels: { en: o.labels.en }, icon: null })));
    expect(draft.questions[4].texts.en.lowLabel).toBe("Very poor");

    draft.questions[0].texts.en.text = "How is our network?";
    draft.questions[0].rules = [{ match: "ALL", action: "END", targetKey: null, conditions: [] }];
    await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body: { revision: draft.revision, texts: draft.texts, questions: draft.questions } });

    expect((await call(publish, { method: "POST", ...id(surveyId), body: {} })).status).toBe(422); // change note required
    const published = await call(publish, { method: "POST", ...id(surveyId), body: { changeNote: "Reworded Q1" } });
    expect(published.body.versionNo).toBe(2);

    const survey = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    expect(survey.currentVersionId).not.toBe(v1);
    expect((await db.surveyVersion.findUniqueOrThrow({ where: { id: v1 } })).status).toBe("SUPERSEDED");
    expect((await lastLog({ subjectId: surveyId, action: "published" }))?.description).toContain('as version 2: "Reworded Q1"');

    const list = await call(versions, id(surveyId));
    expect(list.body.data.map((v: { status: string }) => v.status)).toEqual(["PUBLISHED", "SUPERSEDED"]);
    const diff = await call(compare, { url: `/api/x?a=${v1}&b=${survey.currentVersionId}`, ...id(surveyId) });
    expect(diff.body.data.changed).toEqual([expect.objectContaining({ key: "q_network", fields: ["text", "logic"] })]);
  });

  it("saving with an old revision returns 409", async () => {
    const surveyId = await makeSurvey();
    const draft = (await call(draftRoute.GET, id(surveyId))).body.data;
    const body = { revision: draft.revision, texts: draft.texts, questions: draft.questions };
    expect((await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body })).body).toEqual({ revision: draft.revision + 1 });
    const stale = await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body });
    expect(stale.status).toBe(409);
    expect(stale.body.message).toBe("Someone else changed this survey. Reload to see their changes.");
  });

  it("draft edits are logged at most once per 15 minutes", async () => {
    const surveyId = await makeSurvey();
    for (let i = 0; i < 3; i++) {
      const d = (await call(draftRoute.GET, id(surveyId))).body.data;
      await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body: { revision: d.revision, texts: d.texts, questions: d.questions } });
    }
    expect(await db.activityLog.count({ where: { subjectId: surveyId, action: "draft_edited" } })).toBe(1);
  });
});

describe("scheduler", () => {
  it("moves Scheduled → Live and Live → Closed exactly once, even when run twice at once", async () => {
    const a = await makeSurvey();
    const b = await makeSurvey();
    await call(publish, { method: "POST", ...id(a), body: {} });
    await call(publish, { method: "POST", ...id(b), body: {} });
    await db.survey.update({ where: { id: a }, data: { status: "SCHEDULED", startAt: new Date(Date.now() - 60_000) } });
    await db.survey.update({ where: { id: b }, data: { endAt: new Date(Date.now() - 60_000) } });

    await Promise.all([runStatusCron(), runStatusCron()]);
    expect(await status(a)).toBe("LIVE");
    expect(await status(b)).toBe("CLOSED");
    expect(await db.activityLog.count({ where: { subjectId: a, action: "went_live" } })).toBe(1);
    expect(await db.activityLog.count({ where: { subjectId: b, action: "closed" } })).toBe(1);
    expect((await lastLog({ subjectId: a, action: "went_live" }))?.userName).toBe("System");
  });

  it("the cron endpoint needs the bearer secret", async () => {
    process.env.CRON_SECRET = "test-cron-secret";
    expect((await call(cron, { method: "POST" })).status).toBe(401);
    expect((await call(cron, { method: "POST", headers: { authorization: "Bearer wrong-secret-xxxx" } })).status).toBe(401);
    expect((await call(cron, { method: "POST", headers: { authorization: "Bearer test-cron-secret" } })).status).toBe(200);
  });
});

describe("region scope and listing", () => {
  it("hides surveys outside the user's regions", async () => {
    const regions = await db.region.findMany({ orderBy: { code: "asc" } });
    const surveyId = await makeSurvey({ title: `Scoped ${Date.now()}` });
    const s = (await call(surveyRoute.GET, id(surveyId))).body.data;
    await call(settings, {
      method: "PATCH",
      ...id(surveyId),
      body: { ...settingsBody(s), regionTarget: "SELECTED", regionIds: [regions[0].id] },
    });

    const scoped = await makeUser("Survey Manager");
    await db.user.update({
      where: { id: scoped.id },
      data: { regionScope: "SELECTED", regions: { create: [{ regionId: regions[1].id }] } },
    });
    await actAs(scoped);
    expect((await call(surveyRoute.GET, id(surveyId))).status).toBe(404);
    const list = await call(surveysRoute.GET, { url: `/api/surveys?search=${encodeURIComponent(s.title)}` });
    expect(list.body.data).toHaveLength(0);

    // A scoped user's new survey targets their own regions.
    const created = await call(surveysRoute.POST, {
      method: "POST",
      body: { title: "Mine", channels: ["WEB"] },
    });
    expect(created.body.data).toMatchObject({ regionTarget: "SELECTED", regions: [expect.objectContaining({ id: regions[1].id })] });
  });

  it("lists with status counts, filters and pagination; duplicates", async () => {
    const surveyId = await makeSurvey({ title: `Listing ${Date.now()}` });
    const list = await call(surveysRoute.GET, { url: "/api/surveys?perPage=2&status=DRAFT" });
    expect(list.body.meta.perPage).toBe(2);
    expect(list.body.data.every((r: { status: string }) => r.status === "DRAFT")).toBe(true);
    expect(list.body.counts.DRAFT).toBeGreaterThan(0);
    expect(list.body.counts.ALL).toBeGreaterThanOrEqual(list.body.counts.DRAFT);

    const copy = await call(duplicate, { method: "POST", ...id(surveyId) });
    expect(copy.status).toBe(201);
    expect(copy.body.data.title).toMatch(/^Copy of Listing/);
    expect(copy.body.data.code).toMatch(/^SRV-\d{4}-\d{4}$/);
    const copied = (await call(draftRoute.GET, id(copy.body.data.id))).body.data;
    expect(copied.questions).toHaveLength(sampleSurvey().questions.length);
  });
});

describe("preview", () => {
  it("follows logic rules on USSD and explains the path", async () => {
    const surveyId = await makeSurvey({ channels: ["USSD"] });
    const d = (await call(draftRoute.GET, id(surveyId))).body.data;
    d.questions[0].rules = [
      { match: "ALL", action: "GO_TO", targetKey: "q_rating", conditions: [{ source: "answer", questionKey: "q_network", operator: "is", value: "opt_poor" }] },
    ];
    await call(draftRoute.PUT, { method: "PUT", ...id(surveyId), body: { revision: d.revision, texts: d.texts, questions: d.questions } });

    const base = { answers: {}, respondent: {}, channel: "USSD", language: "en" };
    const first = await call(previewNext, { method: "POST", ...id(surveyId), body: { ...base, currentKey: null } });
    expect(first.body).toMatchObject({ kind: "question", key: "q_network", intro: "Welcome to this survey." });
    expect(first.body.rendered.text).toBe("How do you rate the network?\n1. Good\n2. Okay\n3. Poor");

    const retry = await call(previewNext, { method: "POST", ...id(surveyId), body: { ...base, currentKey: "q_network", reply: "7" } });
    expect(retry.body).toMatchObject({ kind: "retry", retryMessage: "Please choose 1 to 3." });

    const next = await call(previewNext, { method: "POST", ...id(surveyId), body: { ...base, currentKey: "q_network", reply: "3" } });
    expect(next.body).toMatchObject({
      kind: "question",
      key: "q_rating",
      answers: { q_network: "opt_poor" },
      step: { reason: { kind: "rule", ruleIndex: 0, targetKey: "q_rating" } },
    });
    expect(await db.activityLog.count({ where: { subjectId: surveyId, module: "surveys", action: "preview" } })).toBe(0);
  });
});

function settingsBody(s: {
  channels: string[];
  startAt: string | null;
  endAt: string | null;
  regionTarget: string;
  regions: { id: string }[];
  quotas: { regionId: string; target: number }[];
  responseLimit: number | null;
  minCompletionSeconds: number | null;
  allowMultipleAnswers: boolean;
}) {
  return {
    channels: s.channels,
    startAt: s.startAt,
    endAt: s.endAt,
    regionTarget: s.regionTarget,
    regionIds: s.regions.map((r) => r.id),
    quotas: s.quotas.map((q) => ({ regionId: q.regionId, target: q.target })),
    responseLimit: s.responseLimit,
    minCompletionSeconds: s.minCompletionSeconds,
    allowMultipleAnswers: s.allowMultipleAnswers,
  };
}
