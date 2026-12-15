import { describe, expect, it } from "vitest";
import * as logsRoute from "@/app/api/activity-logs/route";
import { GET as getLog } from "@/app/api/activity-logs/[id]/route";
import { GET as exportLogs } from "@/app/api/activity-logs/export/route";
import { POST as logout } from "@/app/api/me/logout/route";
import * as usersRoute from "@/app/api/users/route";
import { db } from "@/server/db";
import { logActivity, stripSecrets } from "@/server/services/activity-log";
import { actAs, call, downloadOf, lastLog, makeUser, roleId } from "../helpers";

describe("activity log", () => {
  it("needs activity_log.view / export", async () => {
    await actAs(await makeUser("Survey Manager"));
    expect((await call(logsRoute.GET)).status).toBe(403);
    expect((await call(exportLogs)).status).toBe(403);
    await actAs(await makeUser("Admin"));
    expect((await call(logsRoute.GET)).status).toBe(200);
  });

  it("filters by module, action, user, dates and search", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin);
    await call(usersRoute.POST, {
      method: "POST",
      body: {
        name: "Filter Target",
        email: `filter-${Date.now()}@test.local`,
        roleId: await roleId("Viewer"),
        status: "ACTIVE",
        language: "EN",
        regionScope: "ALL",
        regionIds: [],
        generatePassword: true,
      },
    });
    const res = await call(logsRoute.GET, {
      url: `/api/activity-logs?module=users&action=created&userId=${admin.id}&search=filter target&dateFrom=${new Date(Date.now() - 60_000).toISOString()}`,
    });
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].description).toBe("Created user Filter Target");
    const one = await call(getLog, { params: { id: res.body.data[0].id } });
    expect(one.body.data.changes.name).toEqual({ old: null, new: "Filter Target" });
  });

  it("exports CSV of the current filters and logs the export", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin);
    const res = await downloadOf(await call(exportLogs, { url: "/api/activity-logs/export?module=roles" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const lines = res.text.replace(/^\uFEFF/, "").trim().split("\n");
    // Phase 7 §9.2: the watermark comment line comes first.
    expect(lines.shift()).toMatch(/^# Exported by .+ – .*Confidential/);
    expect(lines[0]).toBe("date,user,module,action,subject,description,ipAddress,changes");
    expect(lines.slice(1).every((l) => l.includes(",roles,"))).toBe(true);
    const log = await lastLog({ action: "exported" });
    expect(log?.userId).toBe(admin.id);
    expect(log?.description).toMatch(/^Exported activity log \([\d,]+ rows\)$/);
  });

  it("logs logout", async () => {
    const user = await makeUser("Viewer");
    await actAs(user);
    await call(logout, { method: "POST" });
    expect((await lastLog({ subjectId: user.id }))?.action).toBe("logout");
  });

  it("never stores passwords, hashes or tokens", async () => {
    expect(
      stripSecrets({ password: "x", nested: { passwordHash: "y", token: "z", ok: 1 }, list: [{ Password: 1 }] }),
    ).toEqual({ nested: { ok: 1 }, list: [{}] });
    const row = await logActivity(
      { action: "test", module: "test", description: "t", changes: { password: "p", name: { old: "a", new: "b" } } },
      { actor: null },
    );
    expect(row.changes).toEqual({ name: { old: "a", new: "b" } });

    const all = await db.activityLog.findMany({ select: { changes: true, description: true } });
    const dump = JSON.stringify(all);
    expect(dump).not.toMatch(/\$2[aby]\$\d\d\$/); // bcrypt hash
    expect(dump).not.toContain("passwordHash");
    expect(dump).not.toContain("temporaryPassword");
  });

  it("has no update or delete handlers", async () => {
    const list = await import("@/app/api/activity-logs/route");
    const one = await import("@/app/api/activity-logs/[id]/route");
    for (const mod of [list, one] as Record<string, unknown>[]) {
      expect(mod.PATCH).toBeUndefined();
      expect(mod.PUT).toBeUndefined();
      expect(mod.DELETE).toBeUndefined();
    }
  });
});
