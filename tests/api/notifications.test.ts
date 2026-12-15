import { phoneColumns, readPhone } from "@/server/security/crypto/field-crypto";
import { afterEach, describe, expect, it } from "vitest";
import * as listRoute from "@/app/api/notifications/route";
import * as prefsRoute from "@/app/api/notifications/preferences/route";
import { POST as readRoute } from "@/app/api/notifications/read/route";
import { GET as countRoute } from "@/app/api/notifications/unread-count/route";
import { POST as cleanupCron } from "@/app/api/cron/cleanup/route";
import { POST as notificationsCron } from "@/app/api/cron/notifications/route";
import { GET as eraseSearch } from "@/app/api/privacy/search/route";
import { POST as eraseRoute } from "@/app/api/privacy/erase/route";
import { GET as health } from "@/app/api/health/route";
import { trackCron } from "@/server/cron/track";
import { db } from "@/server/db";
import { agentNotSynced, assignmentOverdue, reviewWaiting, surveyEnding } from "@/server/services/notification-jobs";
import { notify } from "@/server/services/notifications";
import { runCleanup } from "@/server/services/privacy";
import { checkJobsHealth } from "@/server/services/system-health";
import { clearSettingsCache } from "@/server/settings";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { liveSurvey } from "../live-survey";

process.env.CRON_SECRET = "test-cron";
const cron = (handler: unknown) => call(handler, { method: "POST", headers: { authorization: "Bearer test-cron" } });
const DAY = 86_400_000;

afterEach(async () => {
  await db.setting.deleteMany({ where: { key: { startsWith: "retention." } } });
  clearSettingsCache();
});

describe("notifications", () => {
  it("are sent once per dedupeKey, read and marked read by their owner only", async () => {
    const u = await makeUser("Viewer");
    const other = await makeUser("Viewer");
    const key = `test:${u.id}`;
    expect(await notify({ type: "report_ready", userIds: [u.id], title: "Report ready: X", link: "/reports", dedupeKey: key })).toBe(1);
    expect(await notify({ type: "report_ready", userIds: [u.id], title: "Report ready: X", link: "/reports", dedupeKey: key })).toBe(0);
    await actAs(u);
    expect((await call(countRoute)).body.data.count).toBe(1);
    const list = await call(listRoute.GET, { url: "/api/notifications?unread=1" });
    expect(list.body.data).toHaveLength(1);
    const id = list.body.data[0].id;
    await actAs(other);
    await call(readRoute, { method: "POST", body: { ids: [id] } });
    await actAs(u);
    expect((await call(countRoute)).body.data.count).toBe(1);
    await call(readRoute, { method: "POST", body: { all: true } });
    expect((await call(countRoute)).body.data.count).toBe(0);
  });

  it("go only to users with the permission inside the region", async () => {
    const [mj, tg] = await Promise.all([db.region.findFirstOrThrow({ where: { code: "MJ" } }), db.region.findFirstOrThrow({ where: { code: "TG" } })]);
    const inMj = await makeUser("Admin");
    await db.user.update({ where: { id: inMj.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: mj.id }] } } });
    const inTg = await makeUser("Admin");
    await db.user.update({ where: { id: inTg.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: tg.id }] } } });
    const viewer = await makeUser("Viewer");
    const key = `region-test-${Date.now()}`;
    await notify({ type: "upload_issue", permission: "field_assignments.update", regionIds: [mj.id], title: "Upload refused", dedupeKey: key });
    const got = (await db.notification.findMany({ where: { dedupeKey: key } })).map((n) => n.userId);
    expect(got).toContain(inMj.id);
    expect(got).not.toContain(inTg.id);
    expect(got).not.toContain(viewer.id);
  });

  it("preferences turn in-app or email off; account security can't be switched off", async () => {
    const u = await makeUser("Viewer");
    await actAs(u);
    const prefs = (await call(prefsRoute.GET)).body.data;
    expect(prefs.find((p: { type: string }) => p.type === "schedule_failed")).toMatchObject({ inApp: true, email: true });
    expect(prefs.find((p: { type: string }) => p.type === "report_ready")).toMatchObject({ inApp: true, email: false });
    await call(prefsRoute.PUT, { method: "PUT", body: { preferences: [{ type: "report_ready", inApp: false, email: false }, { type: "account_security", inApp: false, email: false }] } });
    expect(await notify({ type: "report_ready", userIds: [u.id], title: "Hidden" })).toBe(0);
    expect(await notify({ type: "account_security", userIds: [u.id], title: "Always" })).toBe(1);
    const after = (await call(prefsRoute.GET)).body.data;
    expect(after.find((p: { type: string }) => p.type === "account_security")).toMatchObject({ inApp: true, locked: true });
  });

  it("the hourly job creates each time-based notification once", { timeout: 300_000 }, async () => {
    // A live survey ending tomorrow at 10% of its target.
    const surveyId = await liveSurvey();
    await db.survey.update({ where: { id: surveyId }, data: { endAt: new Date(Date.now() + 12 * 3_600_000), responseLimit: 100, completedCount: 10 } });
    // An overdue field assignment of an agent who never synced.
    const agent = await makeUser("Field Agent");
    const sup = await makeUser("Super Admin");
    const region = await db.region.findFirstOrThrow({ where: { code: "MJ" } });
    const a = await db.fieldAssignment.create({
      data: { surveyId, agentId: agent.id, regionId: region.id, areaName: "Overdue test", target: 10, startDate: new Date(Date.now() - 10 * DAY), endDate: new Date(Date.now() - 2 * DAY), createdById: sup.id, createdAt: new Date(Date.now() - 10 * DAY) },
    });
    const b = await db.fieldAssignment.create({
      data: { surveyId, agentId: agent.id, regionId: region.id, areaName: "Active test", target: 10, startDate: new Date(Date.now() - 10 * DAY), endDate: new Date(Date.now() + 5 * DAY), createdById: sup.id, createdAt: new Date(Date.now() - 10 * DAY) },
    });
    expect(await surveyEnding()).toBeGreaterThanOrEqual(1);
    expect(await surveyEnding()).toBe(0);
    expect(await assignmentOverdue()).toBeGreaterThanOrEqual(1);
    expect(await assignmentOverdue()).toBe(0);
    expect(await agentNotSynced()).toBeGreaterThanOrEqual(1);
    expect(await agentNotSynced()).toBe(0);
    expect(await db.notification.count({ where: { userId: sup.id, type: "agent_not_synced", dedupeKey: { startsWith: `agent_not_synced:${agent.id}:` } } })).toBe(1);
    expect(await db.notification.count({ where: { dedupeKey: `assignment_overdue:${a.id}` } })).toBe(1);
    void b;
    // review_waiting only at 08:00 Somaliland time.
    expect(await reviewWaiting(new Date("2026-11-23T10:00:00Z"))).toBe(0);
    const res = await cron(notificationsCron);
    expect(res.status).toBe(200);
    expect((await call(notificationsCron, { method: "POST" })).status).toBe(401);
  });
});

describe("privacy", () => {
  it("finds a respondent by phone and erases their data, keeping the row and fixing counts", async () => {
    const surveyId = await liveSurvey();
    const s = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    const phone = `+25263${String(Date.now()).slice(-7)}`;
    const r = await db.response.create({
      data: { surveyId, versionId: s.currentVersionId!, channel: "WEB", language: "so", status: "COMPLETED", path: ["q_network"], ...phoneColumns(phone), startedAt: new Date(), lastActivityAt: new Date(), completedAt: new Date(), answers: { create: [{ questionKey: "q_network", questionType: "SINGLE_CHOICE", status: "ANSWERED", valueOptions: ["opt_good"], answeredAt: new Date() }] } },
    });
    await db.survey.update({ where: { id: surveyId }, data: { completedCount: 1 } });
    await actAs(await makeUser("Admin"));
    const found = await call(eraseSearch, { url: `/api/privacy/search?phone=${encodeURIComponent(`0${phone.slice(4)}`)}` });
    expect(found.status).toBe(200);
    expect(found.body.data.responses.map((x: { id: string }) => x.id)).toEqual([r.id]);
    expect((await call(eraseRoute, { method: "POST", body: { responseIds: [r.id], reason: "Asked by phone", confirm: "nope" } })).status).toBe(422);
    const res = await call(eraseRoute, { method: "POST", body: { responseIds: [r.id], reason: "Asked by phone", confirm: "DELETE" } });
    expect(res.status).toBe(200);
    const after = await db.response.findUniqueOrThrow({ where: { id: r.id }, include: { answers: true } });
    expect(after.phoneEnc).toBeNull();
    expect(after.phoneHash).toBeNull();
    expect(after.answers).toHaveLength(0);
    expect(after.erasedAt).not.toBeNull();
    expect(after.deletedAt).not.toBeNull();
    expect((await db.survey.findUniqueOrThrow({ where: { id: surveyId } })).completedCount).toBe(0);
    expect((await lastLog({ action: "data_erased" }))?.description).toMatch(/^Erased the data of 1 responses on request \(phone \+252 63 ••• \d{4}\)$/);
    await actAs(await makeUser("Viewer"));
    expect((await call(eraseSearch, { url: "/api/privacy/search?phone=0634000123" })).status).toBe(403);
  });

  it("the nightly clean-up removes phone numbers only from surveys closed longer than the setting", async () => {
    const make = async (closedDaysAgo: number) => {
      const id = await liveSurvey();
      await db.survey.update({ where: { id }, data: { status: "CLOSED", endAt: new Date(Date.now() - closedDaysAgo * DAY) } });
      const s = await db.survey.findUniqueOrThrow({ where: { id } });
      return db.response.create({ data: { surveyId: id, versionId: s.currentVersionId!, channel: "WEB", language: "so", status: "COMPLETED", path: [], ...phoneColumns("+252634001111"), startedAt: new Date(), lastActivityAt: new Date(), completedAt: new Date() } });
    };
    const old = await make(400);
    const recent = await make(30);
    const result = await runCleanup();
    expect(result.phones).toBeGreaterThanOrEqual(1);
    expect((await db.response.findUniqueOrThrow({ where: { id: old.id } })).phoneEnc).toBeNull();
    expect(readPhone(await db.response.findUniqueOrThrow({ where: { id: recent.id } }))).toBe("+252634001111");
    expect((await lastLog({ action: "cleanup", module: "privacy" }))?.description).toMatch(/^Nightly clean-up: removed [\d,]+ phone numbers, deleted [\d,]+ abandoned responses$/);
    // 0 = never.
    await db.setting.create({ data: { key: "retention.phoneMonths", value: 0 } });
    clearSettingsCache();
    expect((await runCleanup()).phones).toBe(0);
    expect((await cron(cleanupCron)).status).toBe(200);
  });
});

describe("system health", () => {
  it("records cron runs, success and failure, and warns Super Admins about a failing job", async () => {
    await db.cronRun.deleteMany({ where: { name: "reports" } });
    await trackCron("reports", async () => ({ ran: 1 }));
    const ok = await db.cronRun.findFirstOrThrow({ where: { name: "reports" }, orderBy: { startedAt: "desc" } });
    expect(ok).toMatchObject({ success: true, counts: { ran: 1 } });
    for (let i = 0; i < 3; i++) await expect(trackCron("reports", async () => { throw new Error("SMTP down"); })).rejects.toThrow("SMTP down");
    const failed = await db.cronRun.findFirstOrThrow({ where: { name: "reports" }, orderBy: { startedAt: "desc" } });
    expect(failed).toMatchObject({ success: false, message: "SMTP down" });
    const sa = await makeUser("Super Admin");
    await checkJobsHealth();
    expect(await db.notification.count({ where: { userId: sa.id, type: "system_job_failed", dedupeKey: { startsWith: "system_job_failed:reports:failing:" } } })).toBe(1);
    await db.cronRun.deleteMany({ where: { name: "reports" } });
  });

  it("the health endpoint answers without data", async () => {
    const res = await health();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", version: "1.0.0" });
  });
});
