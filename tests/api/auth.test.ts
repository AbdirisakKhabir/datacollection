import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getMe } from "@/app/api/me/route";
import { POST as changePassword } from "@/app/api/me/change-password/route";
import { PATCH as setStatus } from "@/app/api/users/[id]/status/route";
import { db } from "@/server/db";
import { LoginError, verifyLogin } from "@/server/services/auth";
import { actAs, call, keepSession, lastLog, makeUser, resetRateLimits, TEST_PASSWORD } from "../helpers";
import { session } from "../setup/env";

const meta = { ip: "10.1.1.1", userAgent: "vitest" };

async function login(email: string, password: string) {
  try {
    return await verifyLogin({ email, password }, meta);
  } catch (e) {
    if (e instanceof LoginError) return e.code;
    throw e;
  }
}

describe("login", () => {
  beforeEach(() => resetRateLimits());
  afterEach(() => vi.useRealTimers());

  it("succeeds with the right password and records the login", async () => {
    const user = await makeUser("Viewer", { failedLoginAttempts: 2 });
    const result = await login(user.email, TEST_PASSWORD);
    expect(result).toMatchObject({ id: user.id });
    const fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(fresh.failedLoginAttempts).toBe(0);
    expect(fresh.lastLoginAt).not.toBeNull();
    expect(fresh.lastLoginIp).toBe("10.1.1.1");
    expect((await lastLog({ subjectId: user.id }))?.action).toBe("login");
  });

  it("is case-insensitive on email", async () => {
    const user = await makeUser("Viewer");
    expect(await login(user.email.toUpperCase(), TEST_PASSWORD)).toMatchObject({ id: user.id });
  });

  it("fails with a wrong password and logs login_failed", async () => {
    const user = await makeUser("Viewer");
    expect(await login(user.email, "wrong")).toBe("invalid");
    const log = await lastLog({ subjectId: user.id });
    expect(log?.action).toBe("login_failed");
    expect(log?.description).toContain(user.email);
  });

  it("locks after 5 failures and unlocks after 15 minutes", async () => {
    const user = await makeUser("Viewer");
    for (let i = 0; i < 4; i++) expect(await login(user.email, "wrong")).toBe("invalid");
    expect(await login(user.email, "wrong")).toBe("locked");

    let fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(fresh.status).toBe("LOCKED");
    expect(await db.activityLog.count({ where: { subjectId: user.id, action: "account_locked" } })).toBe(1);

    resetRateLimits();
    // Still locked, even with the right password.
    expect(await login(user.email, TEST_PASSWORD)).toBe("locked");

    // Move the lock into the past (= 15 minutes later).
    await db.user.update({ where: { id: user.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect(await login(user.email, TEST_PASSWORD)).toMatchObject({ id: user.id });
    fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(fresh.status).toBe("ACTIVE");
    expect(fresh.failedLoginAttempts).toBe(0);
  });

  it("rejects inactive users", async () => {
    const user = await makeUser("Viewer", { status: "INACTIVE" });
    expect(await login(user.email, TEST_PASSWORD)).toBe("inactive");
  });

  it("rate-limits 5 attempts per minute per IP + email", async () => {
    const user = await makeUser("Viewer");
    for (let i = 0; i < 4; i++) await login(user.email, "wrong");
    await db.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0 } });
    await login(user.email, "wrong");
    expect(await login(user.email, TEST_PASSWORD)).toBe("rate_limited");
  });
});

describe("sessions", () => {
  it("stop working after the user is deactivated", async () => {
    const admin = await makeUser("Admin");
    const user = await makeUser("Viewer");
    await actAs(user);
    const token = keepSession();
    expect((await call(getMe)).status).toBe(200);

    await actAs(admin);
    expect((await call(setStatus, { method: "PATCH", body: { status: "INACTIVE" }, params: { id: user.id } })).status).toBe(200);

    session.current = token;
    expect((await call(getMe)).status).toBe(401);
  });

  it("return 401 when signed out", async () => {
    await actAs(null);
    const res = await call(getMe);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ message: "Please log in." });
  });

  it("/api/me returns role, flat permissions and region scope", async () => {
    const user = await makeUser("Field Agent");
    await actAs(user);
    const res = await call(getMe);
    expect(res.body.role.name).toBe("Field Agent");
    expect(res.body.permissions).toContain("responses.create");
    expect(res.body.regionScope).toBe("ALL");
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });
});

describe("change password", () => {
  beforeEach(() => resetRateLimits());

  it("clears mustChangePassword, bumps sessionVersion and logs it", async () => {
    const user = await makeUser("Viewer", { mustChangePassword: true });
    await actAs(user);
    const res = await call(changePassword, {
      method: "POST",
      body: { currentPassword: TEST_PASSWORD, newPassword: "Fresh-Copper-Kite-58", confirmPassword: "Fresh-Copper-Kite-58" },
    });
    expect(res.status).toBe(200);
    const fresh = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(fresh.mustChangePassword).toBe(false);
    expect(fresh.sessionVersion).toBe(user.sessionVersion + 1);
    expect((await lastLog({ subjectId: user.id }))?.action).toBe("password_changed");
  });

  it("rejects a wrong current password", async () => {
    const user = await makeUser("Viewer");
    await actAs(user);
    const res = await call(changePassword, {
      method: "POST",
      body: { currentPassword: "nope", newPassword: "Fresh-Copper-Kite-58", confirmPassword: "Fresh-Copper-Kite-58" },
    });
    expect(res.status).toBe(422);
    expect(res.body.errors.currentPassword).toBeDefined();
  });

  it("blocks other API calls until the password is changed", async () => {
    const { GET: listUsers } = await import("@/app/api/users/route");
    const user = await makeUser("Admin", { mustChangePassword: true });
    await actAs(user);
    expect((await call(listUsers)).status).toBe(403);
    expect((await call(getMe)).status).toBe(200);
  });
});
