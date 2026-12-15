import { phoneColumns } from "@/server/security/crypto/field-crypto";
import { afterEach, describe, expect, it } from "vitest";
import * as groupRoute from "@/app/api/settings/[group]/route";
import { db } from "@/server/db";
import { checkSameIpBurst, checkTooFast } from "@/server/quality/checks";
import { clearSettingsCache, getSetting } from "@/server/settings";
import { decrypt, encrypt, isEncrypted } from "@/server/settings/crypto";
import { groupKeys, REGISTRY, SETTING_GROUPS, settingDef, type SettingKey } from "@/server/settings/registry";
import { runQualityChecks } from "@/server/quality/run-checks";
import { actAs, call, lastLog, makeUser } from "../helpers";
import { liveSurvey } from "../live-survey";

const KEYS_TOUCHED = ["quality.sameNetworkPerHour", "quality.tooFastSecondsPerQuestion", "email.password", "email.host", "security.minPasswordLength", "retention.phoneMonths", "scores.npsGreenAbove", "public.msgPaused"];

afterEach(async () => {
  await db.setting.deleteMany({ where: { key: { in: KEYS_TOUCHED } } });
  clearSettingsCache();
});

const put = (group: string, body: unknown) => call(groupRoute.PUT, { method: "PUT", body, params: { group } });
const get = (group: string) => call(groupRoute.GET, { params: { group } });

describe("settings registry", () => {
  it("every default passes its own schema, and every group has settings", () => {
    for (const key of Object.keys(REGISTRY) as SettingKey[]) {
      const d = settingDef(key);
      expect(d.schema.safeParse(d.default).success, key).toBe(true);
    }
    for (const g of SETTING_GROUPS) expect(groupKeys(g).length, g).toBeGreaterThan(0);
  });

  it("encrypts secrets with AES-256-GCM", () => {
    const enc = encrypt("s3cret!");
    expect(isEncrypted(enc)).toBe(true);
    expect(enc).not.toContain("s3cret");
    expect(decrypt(enc)).toBe("s3cret!");
    expect(encrypt("s3cret!")).not.toBe(enc); // random IV
  });
});

describe("settings store and API", () => {
  it("uses the default when nothing is stored, and the cache clears on update", async () => {
    await actAs(await makeUser("Admin"));
    expect(await getSetting("quality.sameNetworkPerHour")).toBe(5);
    const res = await put("quality", { values: { "quality.sameNetworkPerHour": 8 } });
    expect(res.status).toBe(200);
    expect(await getSetting("quality.sameNetworkPerHour")).toBe(8);
    const log = await lastLog({ module: "settings", action: "updated" });
    expect(log?.description).toBe("Changed data quality: Same network: responses per hour from 5 to 8");
    // Reset to default.
    await put("quality", { reset: ["quality.sameNetworkPerHour"] });
    expect(await getSetting("quality.sameNetworkPerHour")).toBe(5);
  });

  it("validates values and cross-field rules", async () => {
    await actAs(await makeUser("Admin"));
    const bad = await put("quality", { values: { "quality.sameNetworkPerHour": 0 } });
    expect(bad.status).toBe(422);
    expect(bad.body.errors["quality.sameNetworkPerHour"]).toBeTruthy();
    const order = await put("scores", { values: { "scores.npsGreenAbove": -50 } });
    expect(order.status).toBe(422);
    expect(order.body.errors["scores.npsGreenAbove"][0]).toMatch(/above the red limit/);
  });

  it("never sends secret values to the browser and logs them only as changed", async () => {
    await actAs(await makeUser("Admin"));
    expect((await put("email", { values: { "email.password": "TopSecret-123", "email.host": "smtp.test.local" } })).status).toBe(200);
    const row = await db.setting.findUniqueOrThrow({ where: { key: "email.password" } });
    expect(isEncrypted(row.value)).toBe(true);
    expect(await getSetting("email.password")).toBe("TopSecret-123");
    const view = await get("email");
    expect(JSON.stringify(view.body)).not.toContain("TopSecret");
    const pw = view.body.data.items.find((i: { key: string }) => i.key === "email.password");
    expect(pw).toMatchObject({ value: null, hasValue: true, source: "stored", secret: true });
    const log = await lastLog({ module: "settings", action: "updated" });
    expect(JSON.stringify(log)).not.toContain("TopSecret");
    expect(log?.description).toContain("SMTP password changed");
    // An empty password keeps the saved one.
    await put("email", { values: { "email.password": "" , "email.host": "smtp2.test.local" } });
    expect(await getSetting("email.password")).toBe("TopSecret-123");
  });

  it("only a Super Admin can change Security and Retention; others can view", async () => {
    await actAs(await makeUser("Admin"));
    expect((await get("security")).body.data.canEdit).toBe(false);
    expect((await put("security", { values: { "security.minPasswordLength": 10 } })).status).toBe(403);
    await actAs(await makeUser("Super Admin"));
    expect((await put("security", { values: { "security.minPasswordLength": 10 } })).status).toBe(200);
    expect(await getSetting("security.minPasswordLength")).toBe(10);
    await actAs(await makeUser("Viewer"));
    expect((await get("general")).status).toBe(403);
  });

  it("asks for confirmation before lowering retention when data would be removed", async () => {
    const admin = await makeUser("Super Admin");
    await actAs(admin);
    // A closed survey (ended 3 years ago) with a phone number.
    const surveyId = await liveSurvey();
    await db.survey.update({ where: { id: surveyId }, data: { status: "CLOSED", endAt: new Date(Date.now() - 3 * 365 * 86_400_000) } });
    const s = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    await actAs(admin);
    await db.response.create({ data: { surveyId, versionId: s.currentVersionId!, channel: "WEB", language: "so", status: "COMPLETED", path: [], ...phoneColumns("+252634000999"), startedAt: new Date(), lastActivityAt: new Date(), completedAt: new Date() } });
    const first = await put("retention", { values: { "retention.phoneMonths": 6 } });
    expect(first.status).toBe(409);
    expect(first.body.code).toBe("confirm_required");
    expect(first.body.message).toMatch(/Phone numbers of [\d,]+ responses/);
    expect(await getSetting("retention.phoneMonths")).toBe(12);
    expect((await put("retention", { values: { "retention.phoneMonths": 6 }, confirmed: true })).status).toBe(200);
    expect(await getSetting("retention.phoneMonths")).toBe(6);
  });

  it("a changed quality limit changes the next check's result", async () => {
    const say = (code: string) => code;
    expect(checkSameIpBurst(6, say)).not.toBeNull();
    expect(checkSameIpBurst(6, say, 8)).toBeNull();
    expect(checkTooFast(20, 10, null, say)).not.toBeNull(); // 3 s × 10 = 30 s minimum
    expect(checkTooFast(20, 10, null, say, 1)).toBeNull();

    const surveyId = await liveSurvey();
    await actAs(await makeUser("Admin"));
    const s = await db.survey.findUniqueOrThrow({ where: { id: surveyId } });
    const make = () => db.response.create({ data: { surveyId, versionId: s.currentVersionId!, channel: "WEB", language: "so", status: "COMPLETED", path: [], startedAt: new Date(), lastActivityAt: new Date(), completedAt: new Date(), durationSeconds: 2, answers: { create: [{ questionKey: "q_network", questionType: "SINGLE_CHOICE", status: "ANSWERED", valueOptions: ["opt_good"], answeredAt: new Date() }] } } });
    const r1 = await make();
    expect((await runQualityChecks(r1.id)).map((f) => f.code)).toContain("TOO_FAST");
    await put("quality", { values: { "quality.enabledChecks": ["DUPLICATE_PHONE"] } });
    const r2 = await make();
    expect(await runQualityChecks(r2.id)).toEqual([]);
    await db.setting.deleteMany({ where: { key: "quality.enabledChecks" } });
  });

  it("public survey messages come from settings", async () => {
    await actAs(await makeUser("Admin"));
    const { publicTexts } = await import("@/server/public-texts");
    expect((await publicTexts()).paused).toMatch(/paused for now/);
    await put("public", { values: { "public.msgPaused": "Paused for the holiday (test)" } });
    expect((await publicTexts()).paused).toBe("Paused for the holiday (test)");
  });
});
