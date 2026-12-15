import { describe, expect, it } from "vitest";
import { GET as bootstrap } from "@/app/api/field/bootstrap/route";
import { GET as changes } from "@/app/api/field/changes/route";
import { POST as heartbeat } from "@/app/api/field/heartbeat/route";
import { POST as upload } from "@/app/api/field/sync/interviews/route";
import * as assignmentsRoute from "@/app/api/field-assignments/route";
import * as assignmentRoute from "@/app/api/field-assignments/[id]/route";
import { POST as cancel } from "@/app/api/field-assignments/[id]/cancel/route";
import { GET as mapRoute } from "@/app/api/field-assignments/map/route";
import { GET as agentsRoute } from "@/app/api/field-assignments/agents/route";
import { GET as devicesRoute } from "@/app/api/field-devices/route";
import { POST as block } from "@/app/api/field-devices/[id]/block/route";
import { POST as signOut } from "@/app/api/field-devices/[id]/sign-out/route";
import { GET as issuesRoute } from "@/app/api/field-upload-issues/route";
import { POST as acceptIssue } from "@/app/api/field-upload-issues/[id]/accept/route";
import { POST as reviewRoute } from "@/app/api/responses/[id]/review/route";
import * as draftRoute from "@/app/api/surveys/[id]/draft/route";
import { POST as publish } from "@/app/api/surveys/[id]/publish/route";
import { db } from "@/server/db";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { fieldSetup, interview, NORTH_3KM } from "../field-fixture";

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
/** Like the phone: keeps the newest token each sync returns (old ones expire after 5 minutes of a renewal). */
const latest = new Map<string, string>();
const send = async (token: string, interviews: unknown[], waitingCount?: number) => {
  const res = await call(upload, { method: "POST", body: { interviews, waitingCount }, headers: bearer(latest.get(token) ?? token) });
  if (res.body?.token) latest.set(token, res.body.token);
  return res;
};
const sendExact = (token: string, interviews: unknown[]) => call(upload, { method: "POST", body: { interviews }, headers: bearer(token) });

describe("field app API", () => {
  it("login registers the device and returns the assignments, survey definitions and regions", async () => {
    const s = await fieldSetup();
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const device = await db.fieldDevice.findUniqueOrThrow({ where: { id: s.deviceId } });
    expect(device.tokenHash).not.toBe(s.token); // only the hash is stored
    expect(s.boot.assignments).toHaveLength(1);
    expect(s.boot.assignments[0]).toMatchObject({ id: s.assignmentId, target: 3, area: { radiusM: 2000 }, gpsMode: "REQUIRED" });
    expect(s.boot.surveys[0].definition.questions.length).toBe(7);
    expect((await lastLog({ action: "device_registered" }))?.description).toMatch(/Registered device “Samsung A14 – Chrome”/);

    const again = await call(changes, { url: `/api/field/changes?versions=${s.versionId}`, headers: bearer(s.token) });
    expect(again.body.surveys[0].definition).toBeNull(); // already on the phone
    expect((await call(bootstrap, { headers: { authorization: "Bearer nope" } })).body).toMatchObject({ code: "LOGIN_REQUIRED" });
  });

  it("uploads are saved once as FIELD responses with GPS, counts and assignment progress; repeats are duplicates", async () => {
    const s = await fieldSetup();
    const items = [interview(s), interview(s)];
    const res = await send(s.token, items, 2);
    expect(res.status).toBe(200);
    expect(res.body.results.map((r: { result: string }) => r.result)).toEqual(["accepted", "accepted"]);
    expect(res.body.token).toBeTruthy();

    const r = await db.response.findUniqueOrThrow({ where: { clientResponseId: items[0].clientResponseId }, include: { answers: true, flags: true } });
    expect(r).toMatchObject({ channel: "FIELD", status: "COMPLETED", assignmentId: s.assignmentId, collectedById: s.agent.id, fieldDeviceId: s.deviceId, regionId: s.region.id, gpsStartAccuracyM: 12 });
    expect(Number(r.gpsStartLat)).toBeCloseTo(9.5624, 4);
    expect(r.answers).toHaveLength(7);
    expect(r.flags).toEqual([]);
    expect(await db.answerSelection.count({ where: { responseId: r.id } })).toBe(3); // one option each: single choice, multiple choice, yes/no
    const a = await db.fieldAssignment.findUniqueOrThrow({ where: { id: s.assignmentId } });
    expect(a).toMatchObject({ completedCount: 2, status: "IN_PROGRESS" });
    expect((await db.survey.findUniqueOrThrow({ where: { id: s.surveyId } })).completedCount).toBe(2);

    // The renewed token works; the old one still works for 5 minutes.
    expect((await sendExact(s.token, [items[0]])).body.results[0].result).toBe("duplicate");
    const renewed = (await db.fieldDevice.findUniqueOrThrow({ where: { id: s.deviceId } })).tokenHash;
    const again = await send(s.token, items);
    expect(again.body.results.map((x: { result: string }) => x.result)).toEqual(["duplicate", "duplicate"]);
    expect((await db.fieldAssignment.findUniqueOrThrow({ where: { id: s.assignmentId } })).completedCount).toBe(2);
    expect(renewed).not.toBe((await db.fieldDevice.findUniqueOrThrow({ where: { id: s.deviceId } })).tokenHash);
    await db.fieldDevice.update({ where: { id: s.deviceId }, data: { prevTokenUntil: new Date(Date.now() - 1000) } });
    expect((await sendExact(s.token, [items[0]])).status).toBe(401);

    // Reaching the target completes the assignment.
    expect((await send(s.token, [interview(s)])).body.results[0].result).toBe("accepted");
    expect((await db.fieldAssignment.findUniqueOrThrow({ where: { id: s.assignmentId } })).status).toBe("COMPLETED");
    expect((await lastLog({ action: "synced" }))?.description).toMatch(/sent 2 interviews/);
  });

  it("two uploads of the same interview at the same moment save it once", async () => {
    const s = await fieldSetup();
    const item = interview(s);
    const [a, b] = await Promise.all([send(s.token, [item]), send(s.token, [item])]);
    const results = [a.body.results[0].result, b.body.results[0].result].sort();
    expect(results).toEqual(["accepted", "duplicate"]);
    expect(await db.response.count({ where: { clientResponseId: item.clientResponseId } })).toBe(1);
  });

  it("refused and stopped interviews don't count; refused ones keep no answers", async () => {
    const s = await fieldSetup();
    const refused = interview(s, { outcome: "REFUSED", consent: false, answers: [], path: [], completedAt: null });
    const stopped = interview(s, { outcome: "STOPPED", stopReason: "Respondent left" });
    const res = await send(s.token, [refused, stopped]);
    expect(res.body.results.map((r: { result: string }) => r.result)).toEqual(["accepted", "accepted"]);
    const r1 = await db.response.findUniqueOrThrow({ where: { clientResponseId: refused.clientResponseId }, include: { answers: true } });
    const r2 = await db.response.findUniqueOrThrow({ where: { clientResponseId: stopped.clientResponseId } });
    expect(r1).toMatchObject({ status: "SCREENED_OUT" });
    expect(r1.answers).toHaveLength(0);
    expect(r2).toMatchObject({ status: "ABANDONED", stopReason: "Respondent left" });
    expect(await db.fieldAssignment.findUniqueOrThrow({ where: { id: s.assignmentId } })).toMatchObject({ completedCount: 0, status: "IN_PROGRESS" });
  });

  it("flags: wrong path, outside the area, clock wrong, no GPS, moved, after close", async () => {
    const s = await fieldSetup({ target: 50 });
    const wrongPath = interview(s, { path: ["q_network", "q_nps"] });
    const outside = interview(s, { gpsStart: { ...NORTH_3KM, accuracy: 15 }, gpsEnd: { ...NORTH_3KM, accuracy: 15 } });
    const clock = interview(s, { deviceTimeAtSend: new Date(Date.now() + 2 * 3_600_000).toISOString() });
    const noGps = interview(s, { gpsStart: null, gpsEnd: null, noGpsReason: "No GPS signal" });
    const moved = interview(s, { gpsEnd: { ...NORTH_3KM, accuracy: 10 } });
    await send(s.token, [wrongPath, outside, clock, noGps, moved]);
    const flags = async (id: string) => (await db.qualityFlag.findMany({ where: { response: { clientResponseId: id } } })).map((f) => f.code).sort();
    expect(await flags(wrongPath.clientResponseId)).toEqual(["PATH_MISMATCH"]);
    expect(await flags(outside.clientResponseId)).toEqual(["OUTSIDE_AREA"]);
    expect(await flags(clock.clientResponseId)).toEqual(["CLOCK_WRONG"]);
    expect(await flags(noGps.clientResponseId)).toEqual(["NO_GPS"]);
    expect(await flags(moved.clientResponseId)).toEqual(["MOVED_DURING_INTERVIEW"]);
    const c = await db.response.findUniqueOrThrow({ where: { clientResponseId: clock.clientResponseId } });
    expect(c.clockOffsetSec).toBeGreaterThan(7100);
    // Times are stored corrected: the phone said "2 hours later".
    expect(Math.abs(c.startedAt.getTime() - (Date.parse(clock.startedAt) - c.clockOffsetSec! * 1000))).toBeLessThan(1000);

    // Closed survey: started before → no flag; after → AFTER_CLOSE.
    await db.survey.update({ where: { id: s.surveyId }, data: { status: "CLOSED", endAt: new Date(Date.now() - 30 * 60_000) } });
    const before = interview(s, { startedAt: new Date(Date.now() - 60 * 60_000).toISOString() });
    const after = interview(s, { startedAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    await send(s.token, [before, after]);
    expect(await flags(before.clientResponseId)).toEqual([]);
    expect(await flags(after.clientResponseId)).toEqual(["AFTER_CLOSE"]);
  });

  it("an interview on a superseded version is accepted; an unknown option is refused into upload issues and can be accepted", async () => {
    const s = await fieldSetup({ target: 50 });
    const oldVersion = s.versionId;
    await actAs(s.supervisor);
    await call(draftRoute.POST, { method: "POST", params: { id: s.surveyId } });
    const d = (await call(draftRoute.GET, { params: { id: s.surveyId } })).body.data;
    await call(draftRoute.PUT, { method: "PUT", params: { id: s.surveyId }, body: { revision: d.revision, texts: d.texts, questions: d.questions } });
    expect((await call(publish, { method: "POST", params: { id: s.surveyId }, body: { changeNote: "v2" } })).status).toBe(200);
    const onOld = await send(s.token, [interview(s, { versionId: oldVersion })]);
    expect(onOld.body, JSON.stringify(onOld.body)).toHaveProperty("results");
    expect(onOld.body.results[0].result).toBe("accepted");

    const bad = interview(s, { answers: [{ key: "q_network", value: "opt_fiber", status: "ANSWERED" }] });
    const res = await send(s.token, [bad]);
    expect(res.body.results[0]).toMatchObject({ result: "refused", reason: "INVALID_ANSWER" });
    expect((await send(s.token, [bad])).body.results[0]).toMatchObject({ result: "refused", reason: "INVALID_ANSWER" });
    expect(await db.fieldUploadIssue.count({ where: { clientResponseId: bad.clientResponseId } })).toBe(1);

    await actAs(s.supervisor);
    const issues = (await call(issuesRoute)).body.data;
    const issue = issues.find((i: { reason: string }) => i.reason === "INVALID_ANSWER");
    expect(issue).toBeTruthy();
    const ok = await call(acceptIssue, { method: "POST", params: { id: issue.id }, body: {} });
    expect(ok.status).toBe(200);
    expect(await db.response.count({ where: { clientResponseId: bad.clientResponseId } })).toBe(1);
    expect((await lastLog({ action: "upload_issue_accepted" }))?.description).toMatch(/Accepted an upload/);
  });

  it("someone else's assignment is refused (ASSIGNMENT_NOT_YOURS)", async () => {
    const a = await fieldSetup();
    const b = await fieldSetup({ surveyId: a.surveyId });
    const res = await send(b.token, [interview(a)]);
    expect(res.body.results[0]).toMatchObject({ result: "refused", reason: "ASSIGNMENT_NOT_YOURS" });
  });

  it("data quality: rejecting a field interview lowers the assignment progress", async () => {
    const s = await fieldSetup();
    const item = interview(s);
    await send(s.token, [item]);
    const r = await db.response.findUniqueOrThrow({ where: { clientResponseId: item.clientResponseId } });
    await actAs(s.supervisor);
    await call(reviewRoute, { method: "POST", params: { id: r.id }, body: { decision: "reject", reason: "Fake" } });
    expect((await db.fieldAssignment.findUniqueOrThrow({ where: { id: s.assignmentId } })).completedCount).toBe(0);
  });

  it("devices: sign-out action, block (wipe), deactivated agent, heartbeat", async () => {
    const s = await fieldSetup();
    const hb = await call(heartbeat, { method: "POST", headers: bearer(s.token), body: { appVersion: "1.0.1", waitingCount: 3, storageUsedMb: 4, deviceTime: new Date().toISOString() } });
    expect(hb.body).toMatchObject({ action: null });
    expect(await db.fieldDevice.findUniqueOrThrow({ where: { id: s.deviceId } })).toMatchObject({ appVersion: "1.0.1", waitingCount: 3 });

    await actAs(s.supervisor);
    await call(signOut, { method: "POST", params: { id: s.deviceId }, body: {} });
    const pending = await call(heartbeat, { method: "POST", headers: bearer(s.token), body: { deviceTime: new Date().toISOString() } });
    expect(pending.body.action).toBe("SIGN_OUT");
    // Uploads still work until the phone has sent everything.
    expect((await send(s.token, [interview(s)])).body.results[0].result).toBe("accepted");
    await call(heartbeat, { method: "POST", headers: bearer(s.token), body: { deviceTime: new Date().toISOString(), signedOut: true } });
    expect((await db.fieldDevice.findUniqueOrThrow({ where: { id: s.deviceId } })).status).toBe("SIGNED_OUT");

    const t = await fieldSetup();
    await actAs(t.supervisor);
    await call(block, { method: "POST", params: { id: t.deviceId }, body: { reason: "lost phone" } });
    const blocked = await send(t.token, [interview(t)]);
    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({ code: "WIPE", action: "WIPE" });
    expect((await lastLog({ action: "device_blocked" }))?.description).toMatch(/Blocked device .* \(lost phone\)/);

    const u = await fieldSetup();
    await db.user.update({ where: { id: u.agent.id }, data: { status: "INACTIVE" } });
    const denied = await send(u.token, [interview(u)]);
    expect(denied.status).toBe(401);
    expect(denied.body.code).toBe("LOGIN_REQUIRED");
  });

  it("dashboard: assignments, map and agents in region scope; 403 without permission; cancel, delete rules", async () => {
    const s = await fieldSetup();
    await send(s.token, [interview(s)]);
    await actAs(s.supervisor);
    const list = await call(assignmentsRoute.GET, { url: `/api/x?surveyId=${s.surveyId}` });
    expect(list.body.data.data[0]).toMatchObject({ id: s.assignmentId, completedCount: 1, target: 3 });
    const map = await call(mapRoute, { url: `/api/x?assignmentId=${s.assignmentId}` });
    expect(map.body.data.points).toHaveLength(1);
    expect(map.body.data.areas[0]).toMatchObject({ radiusM: 2000 });
    const agents = await call(agentsRoute, { url: `/api/x?agentId=${s.agent.id}` });
    expect(agents.body.data[0]).toMatchObject({ completed: 1, activeAssignments: 1 });
    expect((await call(devicesRoute)).body.data.some((d: { id: string }) => d.id === s.deviceId)).toBe(true);

    // A supervisor scoped to Togdheer sees none of this Maroodijeex work.
    const tg = await db.region.findFirstOrThrow({ where: { code: "TG" } });
    const scoped = await makeUser("Survey Manager");
    await db.user.update({ where: { id: scoped.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: tg.id }] } } });
    await actAs(scoped);
    expect((await call(assignmentsRoute.GET, { url: `/api/x?surveyId=${s.surveyId}` })).body.data.data).toHaveLength(0);
    expect((await call(mapRoute, { url: `/api/x?assignmentId=${s.assignmentId}` })).body.data.points).toHaveLength(0);
    expect((await call(assignmentRoute.GET, { params: { id: s.assignmentId } })).status).toBe(404);

    await actAs(await makeUser("Viewer"));
    expect((await call(assignmentsRoute.POST, { method: "POST", body: {} })).status).toBe(403);
    await actAs(s.agent);
    expect((await call(devicesRoute)).status).toBe(200); // Field Agent has field_assignments.view
    expect((await call(block, { method: "POST", params: { id: s.deviceId }, body: {} })).status).toBe(403);

    await actAs(s.supervisor);
    expect((await call(assignmentRoute.DELETE, { method: "DELETE", params: { id: s.assignmentId } })).status).toBe(409);
    expect((await call(cancel, { method: "POST", params: { id: s.assignmentId } })).body.data.status).toBe("CANCELLED");
    const after = await call(changes, { url: `/api/field/changes?since=${encodeURIComponent(new Date(Date.now() - 60_000).toISOString())}`, headers: bearer(s.token) });
    expect(after.body.removedAssignmentIds).toContain(s.assignmentId);
  });

  it("bulk assignment splits the target and logs once", async () => {
    const s = await fieldSetup();
    const others = [await makeUser("Field Agent"), await makeUser("Field Agent")];
    await actAs(s.supervisor);
    const today = new Date().toISOString().slice(0, 10);
    const res = await call(assignmentsRoute.POST, {
      method: "POST",
      body: { surveyId: s.surveyId, agentIds: [s.agent.id, ...others.map((o) => o.id)], target: 50, regionId: s.region.id, areaName: "Hargeisa centre", startDate: today, endDate: today, gpsMode: "OPTIONAL" },
    });
    expect(res.status).toBe(201);
    const rows = await db.fieldAssignment.findMany({ where: { batchId: res.body.data.batchId }, orderBy: { target: "desc" } });
    expect(rows.map((r) => r.target)).toEqual([17, 17, 16]);
    expect((await lastLog({ action: "bulk_created" }))?.description).toMatch(/to 3 agents in Maroodijeex, target 50/);
  });
});
