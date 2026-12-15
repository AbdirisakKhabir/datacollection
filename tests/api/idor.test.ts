import { beforeEach, describe, expect, it } from "vitest";
import { GET as getResponse } from "@/app/api/responses/[id]/route";
import { GET as getAssignment } from "@/app/api/field-assignments/[id]/route";
import { GET as getReport } from "@/app/api/reports/[id]/route";
import { POST as markRead } from "@/app/api/notifications/read/route";
import { POST as login } from "@/app/api/field/login/route";
import { POST as upload } from "@/app/api/field/sync/interviews/route";
import { db } from "@/server/db";
import { actAs, call, makeUser, resetRateLimits, TEST_PASSWORD } from "../helpers";
import { fieldSetup, interview } from "../field-fixture";
import { liveSurvey } from "../live-survey";

/**
 * Phase 7 §4.5: object-level checks (IDOR). Changing an id in the URL or
 * body must never reach another region's, agent's or user's records.
 */
beforeEach(() => resetRateLimits());

async function scopedUser(role: string, regionCode: string) {
  const region = await db.region.findFirstOrThrow({ where: { code: regionCode } });
  const u = await makeUser(role);
  await db.user.update({ where: { id: u.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: region.id }] } } });
  return u;
}

describe("object-level access (IDOR)", () => {
  it("a Togdheer user can't read a Maroodijeex response by changing the id", async () => {
    const mj = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const surveyId = await liveSurvey({ settings: { regionTarget: "SELECTED", regionIds: [mj.id] } });
    const s = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    const r = await db.response.create({ data: { surveyId, versionId: s.currentVersionId!, channel: "WEB", language: "so", status: "COMPLETED", regionId: mj.id, path: [], startedAt: new Date(), lastActivityAt: new Date(), completedAt: new Date() } });

    await actAs(await scopedUser("Survey Manager", "TG"));
    expect((await call(getResponse, { params: { id: r.id } })).status).toBe(404);
    await actAs(await scopedUser("Survey Manager", "MJ"));
    expect((await call(getResponse, { params: { id: r.id } })).status).toBe(200);
  });

  it("an agent can't read another agent's assignment", async () => {
    const s = await fieldSetup();
    await actAs(await makeUser("Field Agent"));
    expect((await call(getAssignment, { params: { id: s.assignmentId } })).status).toBe(404);
    await actAs(s.agent);
    expect((await call(getAssignment, { params: { id: s.assignmentId } })).status).toBe(200);
    await actAs(s.supervisor);
    expect((await call(getAssignment, { params: { id: s.assignmentId } })).status).toBe(200);
  });

  it("a user can't read another user's private report", async () => {
    const surveyId = await liveSurvey();
    const owner = await makeUser("Survey Manager");
    const report = await db.savedReport.create({ data: { title: "Private", surveyId, language: "en", filters: {}, sections: [], ownerId: owner.id, isShared: false } });
    await actAs(await makeUser("Survey Manager"));
    expect((await call(getReport, { params: { id: report.id } })).status).toBe(404);
    await actAs(owner);
    expect((await call(getReport, { params: { id: report.id } })).status).toBe(200);
  });

  it("a user can't mark another user's notification as read", async () => {
    const owner = await makeUser("Viewer");
    const n = await db.notification.create({ data: { userId: owner.id, type: "report_ready", title: "Yours" } });
    await actAs(await makeUser("Viewer"));
    const res = await call(markRead, { method: "POST", body: { ids: [n.id] } });
    expect(res.body.data.updated).toBe(0);
    expect((await db.notification.findUniqueOrThrow({ where: { id: n.id } })).readAt).toBeNull();
  });

  it("the field API can't upload into another agent's assignment", async () => {
    const s = await fieldSetup();
    const other = await makeUser("Field Agent");
    const phone = await call(login, { method: "POST", body: { email: other.email, password: TEST_PASSWORD, deviceName: "Other phone", appVersion: "1.0.0" }, headers: { "x-forwarded-for": "10.77.0.1" } });
    expect(phone.status).toBe(200);
    const res = await call(upload, { method: "POST", headers: { authorization: `Bearer ${phone.body.token}` }, body: { interviews: [interview(s)], waitingCount: 1 } });
    expect(res.status).toBe(200);
    expect(res.body.results[0].result).not.toBe("accepted");
    expect(await db.response.count({ where: { assignmentId: s.assignmentId } })).toBe(0);
  });
});
