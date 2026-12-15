import { randomBytes } from "node:crypto";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { GET as mySessions } from "@/app/api/account/sessions/route";
import { DELETE as endMine } from "@/app/api/account/sessions/[id]/route";
import { POST as stepUp } from "@/app/api/auth/step-up/route";
import * as usersRoute from "@/app/api/users/route";
import { DELETE as deleteResponseRoute } from "@/app/api/responses/[id]/route";
import { GET as exportLogs } from "@/app/api/activity-logs/export/route";
import { GET as responsesRoute } from "@/app/api/responses/route";
import { PUT as emergencyRoute } from "@/app/api/security/emergency/route";
import { POST as changePassword } from "@/app/api/me/change-password/route";
import { POST as publicStart } from "@/app/api/public/s/[token]/start/route";
import { db } from "@/server/db";
import { poolConfigFromUrl } from "@/server/db-config";
import { getCurrentUser } from "@/server/authorize";
import { clearEmergencyCache } from "@/server/security/emergency";
import { createSession, validateSession } from "@/server/security/sessions";
import { recordDevice } from "@/server/security/login-session";
import { deactivateUnusedAccounts } from "@/server/security/access-reviews";
import { verifyChain } from "@/server/security/log-chain";
import { verifyLogin, LoginError } from "@/server/services/auth";
import { clearSettingsCache } from "@/server/settings";
import { logger } from "@/server/logger";
import { actAs, call, downloadOf, makeUser, resetRateLimits, TEST_PASSWORD } from "../helpers";
import { liveSurvey } from "../live-survey";
import { session } from "../setup/env";

beforeEach(() => resetRateLimits());

const meta = { ip: "10.1.2.3", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" };

describe("database-backed sessions (§3.1)", () => {
  it("ending one session stops only that session", async () => {
    const u = await makeUser("Viewer");
    const a = await createSession(u.id, meta);
    const b = await createSession(u.id, meta);
    session.current = { userId: u.id, sessionVersion: 0, sessionId: a.id };
    const list = await call(mySessions);
    expect(list.body.data.map((s: { id: string; current: boolean }) => [s.id, s.current])).toEqual(expect.arrayContaining([[a.id, true], [b.id, false]]));
    expect((await call(endMine, { method: "DELETE", params: { id: b.id } })).status).toBe(200);
    expect(await validateSession(b.id, u.id)).toBeNull();
    expect(await validateSession(a.id, u.id)).not.toBeNull();
  });

  it("the session limit ends the oldest", async () => {
    const u = await makeUser("Viewer");
    const s1 = await createSession(u.id, meta, null, new Date(Date.now() - 3000));
    const s2 = await createSession(u.id, meta, null, new Date(Date.now() - 2000));
    const s3 = await createSession(u.id, meta, null, new Date(Date.now() - 1000));
    const s4 = await createSession(u.id, meta);
    expect((await db.userSession.findUniqueOrThrow({ where: { id: s1.id } })).revokedBy).toBe("limit");
    for (const s of [s2, s3, s4]) expect(await validateSession(s.id, u.id)).not.toBeNull();
  });

  it("idle and absolute timeouts", async () => {
    const u = await makeUser("Viewer");
    const idle = await createSession(u.id, meta);
    await db.userSession.update({ where: { id: idle.id }, data: { lastSeenAt: new Date(Date.now() - 9 * 3_600_000) } });
    expect(await validateSession(idle.id, u.id)).toBeNull(); // 8 h idle limit
    const old = await createSession(u.id, meta);
    await db.userSession.update({ where: { id: old.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await validateSession(old.id, u.id)).toBeNull(); // 12 h absolute limit
    const created = await createSession(u.id, meta);
    expect(created.expiresAt.getTime() - created.createdAt.getTime()).toBe(12 * 3_600_000);
  });

  it("a request whose session row was revoked is signed out", async () => {
    const u = await makeUser("Viewer");
    const row = await actAs(u);
    expect(await getCurrentUser()).not.toBeNull();
    await db.userSession.update({ where: { id: row!.id }, data: { revokedAt: new Date() } });
    session.current = { ...session.current! };
    const { GET } = await import("@/app/api/me/route");
    expect((await call(GET)).status).toBe(401);
  });

  it("a new device is reported to the user once; a known one isn't", async () => {
    const u = await makeUser("Viewer");
    expect(await recordDevice(u.id, "a".repeat(64), meta)).toBe(false); // first device ever
    expect(await recordDevice(u.id, "b".repeat(64), meta)).toBe(true);
    expect(await recordDevice(u.id, "b".repeat(64), meta)).toBe(false);
    const n = await db.notification.findFirst({ where: { userId: u.id, type: "account_security" } });
    expect(n?.body).toMatch(/^New sign-in to your account from Chrome on Windows, .+ If this wasn't you/);
    expect(await db.activityLog.count({ where: { userId: u.id, action: "new_device_login" } })).toBe(1);
  });
});

describe("passwords and login (§3.2, §3.5)", () => {
  it("refuses weak, common, personal and reused passwords", async () => {
    const u = await makeUser("Viewer");
    await actAs(u);
    const change = (p: string, current = TEST_PASSWORD) => call(changePassword, { method: "POST", body: { currentPassword: current, newPassword: p, confirmPassword: p } });
    expect((await change("password123")).body.errors.newPassword[0]).toMatch(/at least|Too common/);
    expect((await change("qwerty123456")).body.errors.newPassword[0]).toMatch(/Too common/);
    expect((await change(`${u.name.split(" ")[0]}-river-lamp-42`)).body.errors.newPassword[0]).toMatch(/name/);
    resetRateLimits();
    expect((await change("Amber-Copper-Lantern-71")).status).toBe(200);
    await actAs(u);
    expect((await change(TEST_PASSWORD, "Amber-Copper-Lantern-71")).body.errors.newPassword[0]).toMatch(/used this password recently/);
    expect(await db.passwordHistory.count({ where: { userId: u.id } })).toBe(1);
  });

  it("blocks an address after 20 failed sign-ins in 15 minutes", async () => {
    const ip = `10.66.${Math.floor(Math.random() * 250)}.9`;
    await db.securityEvent.createMany({ data: Array.from({ length: 20 }, (_, i) => ({ kind: "login_failed", ipAddress: ip, subject: `x${i}@test.local` })) });
    const u = await makeUser("Viewer");
    await expect(verifyLogin({ email: u.email, password: TEST_PASSWORD }, { ip, userAgent: null })).rejects.toMatchObject({ code: "rate_limited" });
    await expect(verifyLogin({ email: u.email, password: TEST_PASSWORD }, { ip: "10.67.0.1", userAgent: null })).resolves.toMatchObject({ id: u.id });
  });

  it("same answer for an unknown email and a wrong password", async () => {
    const u = await makeUser("Viewer");
    const a = await verifyLogin({ email: "nobody@test.local", password: "x" }, meta).catch((e: LoginError) => e.code);
    const b = await verifyLogin({ email: u.email, password: "wrong" }, meta).catch((e: LoginError) => e.code);
    expect(a).toBe("invalid");
    expect(b).toBe("invalid");
  });

  it("an old weak password must be changed at the next login", async () => {
    const bcrypt = (await import("bcryptjs")).default;
    const u = await makeUser("Viewer");
    await db.user.update({ where: { id: u.id }, data: { passwordHash: bcrypt.hashSync("password123", 4) } });
    await verifyLogin({ email: u.email, password: "password123" }, { ip: "10.68.0.1", userAgent: null });
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).mustChangePassword).toBe(true);
  });
});

describe("step-up confirmation (§3.4)", () => {
  it("risky actions answer STEP_UP_REQUIRED until the password is confirmed", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin, { stepUp: false });
    const body = { name: "New Person", email: `np-${Date.now()}@test.local`, phone: "", roleId: (await db.role.findUniqueOrThrow({ where: { name: "Viewer" } })).id, status: "ACTIVE", language: "EN", regionScope: "ALL", regionIds: [], generatePassword: true };
    const first = await call(usersRoute.POST, { method: "POST", body });
    expect(first.status).toBe(403);
    expect(first.body.code).toBe("STEP_UP_REQUIRED");
    expect((await call(exportLogs, { url: "/api/activity-logs/export" })).body.code).toBe("STEP_UP_REQUIRED");
    expect((await call(deleteResponseRoute, { method: "DELETE", params: { id: "cfakefakefakefakefakefake" } })).body.code).toBe("STEP_UP_REQUIRED");
    expect((await call(stepUp, { method: "POST", body: { password: "wrong" } })).status).toBe(422);
    expect((await call(stepUp, { method: "POST", body: { password: TEST_PASSWORD } })).status).toBe(200);
    expect((await call(usersRoute.POST, { method: "POST", body })).status).toBe(201);
  });

  it("an old confirmation doesn't count", async () => {
    const admin = await makeUser("Admin");
    const row = await actAs(admin);
    await db.userSession.update({ where: { id: row!.id }, data: { stepUpAt: new Date(Date.now() - 11 * 60_000) } });
    expect((await call(exportLogs, { url: "/api/activity-logs/export" })).body.code).toBe("STEP_UP_REQUIRED");
  });
});

describe("request checks (§6)", () => {
  it("a POST with the session cookie from another site is refused; public and field APIs aren't affected", async () => {
    await actAs(await makeUser("Admin"));
    const evil = new NextRequest("http://localhost/api/users", { method: "POST", headers: { "content-type": "application/json", cookie: "authjs.session-token=x", origin: "https://evil.example", host: "localhost" }, body: "{}" });
    const res = await usersRoute.POST(evil, { params: Promise.resolve({}) });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("BAD_ORIGIN");
    const pub = new NextRequest("http://localhost/api/public/s/nope/start", { method: "POST", headers: { "content-type": "application/json", cookie: "authjs.session-token=x", origin: "https://evil.example" }, body: "{}" });
    expect((await publicStart(pub, { params: Promise.resolve({ token: "nope" }) })).status).not.toBe(403);
  });

  it("unknown fields in a body return 422", async () => {
    await actAs(await makeUser("Admin"));
    const res = await call(stepUp, { method: "POST", body: { password: "x", isAdmin: true } });
    expect(res.status).toBe(422);
    expect(res.body.errors.isAdmin).toEqual(["This field isn't allowed."]);
  });

  it("ids in URLs are checked before the database; errors carry an error id, never details", async () => {
    await actAs(await makeUser("Admin"));
    expect((await call(deleteResponseRoute, { method: "DELETE", params: { id: "1' OR '1'='1" } })).status).toBe(404);
    const { errorResponse } = await import("@/server/http");
    const body = await errorResponse(new Error("SELECT * FROM users WHERE secret")).json();
    expect(body.message).toMatch(/^Something went wrong\. Error id: [A-Z2-9]{5}$/);
    expect(JSON.stringify(body)).not.toMatch(/SELECT|users|at .*\.ts/);
  });
});

describe("emergency switches (§10.1)", () => {
  afterAll(async () => {
    await db.emergencySwitch.updateMany({ data: { isOn: false } });
    clearEmergencyCache();
  });

  it("read-only mode blocks changes except for Super Admins; exports switch; all logged", async () => {
    const sa = await makeUser("Super Admin");
    await actAs(sa);
    expect((await call(emergencyRoute, { method: "PUT", body: { switch: "read_only", on: true, reason: "drill" } })).status).toBe(200);
    expect(await db.securityAlert.findFirst({ where: { code: "EMERGENCY_SWITCH" }, orderBy: { createdAt: "desc" } })).not.toBeNull();
    const admin = await makeUser("Admin");
    await actAs(admin);
    const blocked = await call(stepUp, { method: "POST", url: "/api/auth/step-up", body: { password: TEST_PASSWORD } }); // always allowed
    expect(blocked.status).toBe(200);
    const res = await call(usersRoute.POST, { method: "POST", body: {} });
    expect(res.status).toBe(423);
    expect(res.body.code).toBe("READ_ONLY");
    expect((await call(responsesRoute, { url: "/api/responses" })).status).toBe(200); // reading still works
    await actAs(sa);
    expect((await call(usersRoute.POST, { method: "POST", body: {} })).status).toBe(422); // Super Admin passes (then validation)
    await call(emergencyRoute, { method: "PUT", body: { switch: "read_only", on: false, reason: "drill over" } });
    await call(emergencyRoute, { method: "PUT", body: { switch: "disable_exports", on: true, reason: "leak" } });
    expect((await call(exportLogs, { url: "/api/activity-logs/export" })).body.code).toBe("EXPORTS_DISABLED");
    const off = await call(emergencyRoute, { method: "PUT", body: { switch: "disable_exports", on: false, reason: "all clear" } });
    expect(off.body).toMatchObject({ data: expect.anything() });
    expect(await db.activityLog.count({ where: { action: "emergency_switch", userId: sa.id } })).toBe(4);
  });

  it("pausing public links shows the paused message", async () => {
    const id = await liveSurvey();
    const link = await db.shareLink.findFirstOrThrow({ where: { surveyId: id } });
    const sa = await makeUser("Super Admin");
    await actAs(sa);
    await call(emergencyRoute, { method: "PUT", body: { switch: "pause_public", on: true, reason: "flood" } });
    const res = await publicStart(new NextRequest(`http://localhost/api/public/s/${link.token}/start`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({}) }), { params: Promise.resolve({ token: link.token }) });
    const out = await res.json();
    expect(out.data?.type ?? out.type).toBe("blocked");
    expect(out.data?.reason ?? out.reason).toBe("paused");
    await call(emergencyRoute, { method: "PUT", body: { switch: "pause_public", on: false, reason: "done" } });
  });
});

describe("exports (§9.2)", () => {
  it("watermarked, single-use, expire after 10 minutes", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin);
    const link = await call(exportLogs, { url: "/api/activity-logs/export?module=roles" });
    const file = await downloadOf(link);
    expect(file.text).toContain(`# Exported by ${admin.name}`);
    const again = await downloadOf(link);
    expect(again.status, again.text).toBe(404);
    const late = await call(exportLogs, { url: "/api/activity-logs/export?module=roles" });
    const id = /downloads\/([^?]+)/.exec(late.body.data.downloadUrl)![1];
    await db.exportDownload.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect([403, 404]).toContain((await downloadOf(late)).status);
    await actAs(await makeUser("Admin"));
    const other = await call(exportLogs, { url: "/api/activity-logs/export?module=roles" });
    await actAs(admin);
    expect([403, 404]).toContain((await downloadOf(other)).status); // someone else's link
  });
});

describe("unused accounts (§4.2)", () => {
  it("deactivates after the setting; field agents count from their last sync", async () => {
    const old = new Date(Date.now() - 100 * 86_400_000);
    const unused = await makeUser("Viewer");
    await db.user.update({ where: { id: unused.id }, data: { lastLoginAt: old, createdAt: old } });
    const agent = await makeUser("Field Agent");
    await db.user.update({ where: { id: agent.id }, data: { lastLoginAt: old, lastActivityAt: new Date(), createdAt: old } });
    const never = await makeUser("Viewer");
    await db.user.update({ where: { id: never.id }, data: { createdAt: new Date(Date.now() - 20 * 86_400_000) } });
    await deactivateUnusedAccounts();
    const status = async (id: string) => (await db.user.findUniqueOrThrow({ where: { id } })).status;
    expect(await status(unused.id)).toBe("INACTIVE");
    expect(await status(never.id)).toBe("INACTIVE");
    expect(await status(agent.id)).toBe("ACTIVE");
    expect((await db.user.findUniqueOrThrow({ where: { id: unused.id } })).deactivatedReason).toBe("unused");
  });
});

describe("phone numbers (§5.2)", () => {
  it("no plain phone number is stored anywhere", async () => {
    const cols = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'phone'`;
    expect(Number(cols[0].n)).toBe(0);
    const plain = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM responses WHERE phoneEnc LIKE '%+2526%'`;
    expect(Number(plain[0].n)).toBe(0);
  });
});

describe("tamper-evident activity log (§8.3)", () => {
  it("the chain verifies, and changing one row breaks it at that row", async () => {
    await actAs(await makeUser("Admin"));
    const first = await verifyChain(db);
    expect(first.ok).toBe(true);
    const row = await db.activityLog.findFirstOrThrow({ orderBy: { seq: "desc" }, skip: 3 });
    await db.activityLog.update({ where: { id: row.id }, data: { description: `${row.description} (edited)` } });
    try {
      const broken = await verifyChain(db);
      expect(broken).toMatchObject({ ok: false, firstBrokenSeq: row.seq });
    } finally {
      await db.activityLog.update({ where: { id: row.id }, data: { description: row.description } });
    }
    expect((await verifyChain(db)).ok).toBe(true);
  });

  it("the app's database user can't update or delete activity log rows", async () => {
    const name = `dct_app_t${randomBytes(3).toString("hex")}`;
    const pass = randomBytes(12).toString("hex");
    const tables = await db.$queryRaw<{ t: string }[]>`SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
    const dbName = (await db.$queryRaw<{ d: string }[]>`SELECT DATABASE() d`)[0].d;
    await db.$executeRawUnsafe(`CREATE USER '${name}'@'%' IDENTIFIED BY '${pass}'`);
    try {
      // Same rule as scripts/db-grants.ts.
      for (const { t } of tables) {
        const rights = t === "activity_logs" ? "SELECT, INSERT" : "SELECT, INSERT, UPDATE, DELETE";
        await db.$executeRawUnsafe(`GRANT ${rights} ON \`${dbName}\`.\`${t}\` TO '${name}'@'%'`);
      }
      const url = new URL(process.env.DATABASE_URL!);
      url.username = name;
      url.password = pass;
      const app = new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(url.toString())) });
      try {
        const row = await app.activityLog.findFirstOrThrow({ orderBy: { seq: "asc" } });
        await expect(app.$executeRawUnsafe(`UPDATE activity_logs SET description = 'x' WHERE id = '${row.id}'`)).rejects.toThrow(/denied/i);
        await expect(app.$executeRawUnsafe(`DELETE FROM activity_logs WHERE id = '${row.id}'`)).rejects.toThrow(/denied/i);
        expect(await app.user.count()).toBeGreaterThan(0);
      } finally {
        await app.$disconnect();
      }
    } finally {
      await db.$executeRawUnsafe(`DROP USER '${name}'@'%'`);
    }
  });
});

describe("personal data in logs (§9.3)", () => {
  it("no phone numbers, emails, tokens or passwords in the log output", async () => {
    const lines: string[] = [];
    const orig = { info: logger.info, warn: logger.warn, error: logger.error };
    const capture = (fn: (...a: unknown[]) => void) => (...args: unknown[]) => {
      lines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { message: v.message, stack: v.stack } : v)));
      return fn.apply(logger, args);
    };
    logger.info = capture(orig.info) as typeof logger.info;
    logger.warn = capture(orig.warn) as typeof logger.warn;
    logger.error = capture(orig.error) as typeof logger.error;
    try {
      const u = await makeUser("Admin");
      await verifyLogin({ email: u.email, password: "Wrong-Password-1" }, meta).catch(() => undefined);
      await actAs(u);
      await call(changePassword, { method: "POST", body: { currentPassword: TEST_PASSWORD, newPassword: "Silver-Kettle-Moon-33", confirmPassword: "Silver-Kettle-Moon-33" } });
      const { errorResponse } = await import("@/server/http");
      errorResponse(new Error("boom"));
    } finally {
      Object.assign(logger, orig);
    }
    const out = lines.join("\n");
    expect(out).not.toMatch(/\+?2526\d{8}/);
    expect(out).not.toMatch(/[\w.-]+@test\.local/);
    expect(out).not.toMatch(/Wrong-Password-1|Silver-Kettle-Moon-33|Quiet-Harbor-Lamp-47/);
    expect(out).not.toMatch(/Bearer\s+\w{20,}/);
  });
});

afterAll(() => clearSettingsCache());
