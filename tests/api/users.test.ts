import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as usersRoute from "@/app/api/users/route";
import * as userRoute from "@/app/api/users/[id]/route";
import { POST as resetPassword } from "@/app/api/users/[id]/reset-password/route";
import { PATCH as setStatus } from "@/app/api/users/[id]/status/route";
import { POST as unlock } from "@/app/api/users/[id]/unlock/route";
import { db } from "@/server/db";
import { actAs, call, lastLog, makeUser, resetRateLimits, roleId } from "../helpers";

let viewerRoleId: string;
let superRoleId: string;

beforeAll(async () => {
  viewerRoleId = await roleId("Viewer");
  superRoleId = await roleId("Super Admin");
});
beforeEach(() => resetRateLimits());

/** The edit form's body (no password fields: unknown fields are refused, Phase 7 §6.1). */
function editUser(overrides: Record<string, unknown> = {}) {
  const { generatePassword: _g, password: _p, ...rest } = newUser(overrides) as Record<string, unknown>;
  void _g;
  void _p;
  return rest;
}

function newUser(overrides: Record<string, unknown> = {}) {
  const n = Math.random().toString(36).slice(2, 8);
  return {
    name: `Hodan Ali ${n}`,
    email: `hodan.${n}@Example.com`,
    phone: "",
    roleId: viewerRoleId,
    status: "ACTIVE",
    language: "EN",
    regionScope: "ALL",
    regionIds: [],
    generatePassword: true,
    ...overrides,
  };
}

describe("permissions on user endpoints", () => {
  it("each endpoint returns 403 without its permission and 2xx with it", async () => {
    const target = await makeUser("Viewer");
    const manager = await makeUser("Survey Manager");
    const admin = await makeUser("Admin");
    const cases = [
      { h: usersRoute.GET, opts: {} },
      { h: usersRoute.POST, opts: { method: "POST", body: newUser() } },
      { h: userRoute.GET, opts: { params: { id: target.id } } },
      { h: userRoute.PATCH, opts: { method: "PATCH", params: { id: target.id }, body: { ...editUser(), name: "Renamed" } } },
      { h: setStatus, opts: { method: "PATCH", params: { id: target.id }, body: { status: "ACTIVE" } } },
      { h: resetPassword, opts: { method: "POST", params: { id: target.id } } },
      { h: unlock, opts: { method: "POST", params: { id: target.id } } },
    ];
    for (const c of cases) {
      await actAs(manager);
      expect((await call(c.h, c.opts)).status).toBe(403);
      await actAs(admin);
      expect((await call(c.h, c.opts)).status).toBeLessThan(300);
    }
    await actAs(manager);
    expect((await call(userRoute.DELETE, { method: "DELETE", params: { id: target.id } })).status).toBe(403);
    await actAs(admin);
    expect((await call(userRoute.DELETE, { method: "DELETE", params: { id: target.id } })).status).toBe(200);
  });

  it("a Survey Manager can't call /api/users", async () => {
    await actAs(await makeUser("Survey Manager"));
    const res = await call(usersRoute.GET);
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("You do not have permission to view users.");
  });
});

describe("creating users", () => {
  it("returns the temporary password once and forces a change", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin);
    const res = await call(usersRoute.POST, { method: "POST", body: newUser() });
    expect(res.status).toBe(201);
    expect(res.body.temporaryPassword).toMatch(/^.{14}$/);
    expect(res.body.data.email).toBe(res.body.data.email.toLowerCase());
    const saved = await db.user.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(saved.mustChangePassword).toBe(true);
    expect(saved.createdById).toBe(admin.id);
    // Never shown again.
    const again = await call(userRoute.GET, { params: { id: saved.id } });
    expect(JSON.stringify(again.body)).not.toContain(res.body.temporaryPassword);
  });

  it("rejects a duplicate email with 422", async () => {
    await actAs(await makeUser("Admin"));
    const existing = await makeUser("Viewer");
    const res = await call(usersRoute.POST, {
      method: "POST",
      body: newUser({ email: existing.email.toUpperCase() }),
    });
    expect(res.status).toBe(422);
    expect(res.body).toEqual({
      message: "Validation failed",
      errors: { email: ["This email is already used."] },
    });
  });

  it("requires regionIds when regionScope is SELECTED", async () => {
    await actAs(await makeUser("Admin"));
    const res = await call(usersRoute.POST, {
      method: "POST",
      body: newUser({ regionScope: "SELECTED", regionIds: [] }),
    });
    expect(res.status).toBe(422);
    expect(res.body.errors.regionIds).toEqual(["Select at least one region."]);
  });

  it("validates a typed password and phone format", async () => {
    await actAs(await makeUser("Admin"));
    const weak = await call(usersRoute.POST, {
      method: "POST",
      body: newUser({ generatePassword: false, password: "weakpass" }),
    });
    expect(weak.status).toBe(422);
    expect(weak.body.errors.password).toBeDefined();
    const phone = await call(usersRoute.POST, { method: "POST", body: newUser({ phone: "0634000000" }) });
    expect(phone.body.errors.phone).toBeDefined();
  });

  it("only a Super Admin can give the Super Admin role", async () => {
    await actAs(await makeUser("Admin"));
    const res = await call(usersRoute.POST, { method: "POST", body: newUser({ roleId: superRoleId }) });
    expect(res.status).toBe(403);
    await actAs(await makeUser("Super Admin"));
    const ok = await call(usersRoute.POST, { method: "POST", body: newUser({ roleId: superRoleId }) });
    expect(ok.status).toBe(201);
  });
});

describe("self-protection and the last Super Admin", () => {
  it("a user can't deactivate, delete or change the role of themselves", async () => {
    const admin = await makeUser("Admin");
    await actAs(admin);
    expect((await call(setStatus, { method: "PATCH", params: { id: admin.id }, body: { status: "INACTIVE" } })).status).toBe(403);
    expect((await call(userRoute.DELETE, { method: "DELETE", params: { id: admin.id } })).status).toBe(403);
    const patch = await call(userRoute.PATCH, {
      method: "PATCH",
      params: { id: admin.id },
      body: editUser({ name: admin.name, email: admin.email, roleId: viewerRoleId }),
    });
    expect(patch.status).toBe(403);
  });

  it("the last active Super Admin can't be deactivated, deleted or moved", async () => {
    const { setUserStatus, deleteUser, updateUser } = await import("@/server/services/users");
    const actorUser = await makeUser("Super Admin");
    const last = await makeUser("Super Admin");
    // A session with a fresh password confirmation (deleting needs step-up, Phase 7 §3.4).
    const session = await actAs(actorUser);
    const actor = {
      id: actorUser.id,
      name: actorUser.name,
      email: actorUser.email,
      avatarUrl: null,
      language: "EN" as const,
      mustChangePassword: false,
      role: { id: superRoleId, name: "Super Admin", isLocked: true },
      permissions: [],
      regionScope: "ALL" as const,
      regionIds: [],
      sessionId: session!.id,
      stepUpAt: new Date(),
    };

    // With another active Super Admin around, deactivating `last` is allowed.
    await setUserStatus(actor, last.id, "INACTIVE");
    await setUserStatus(actor, last.id, "ACTIVE");

    // Now make `last` the only active Super Admin.
    const others = await db.user.findMany({
      where: { role: { isLocked: true }, status: "ACTIVE", id: { not: last.id } },
      select: { id: true },
    });
    await db.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: "INACTIVE" } });

    try {
      await expect(setUserStatus(actor, last.id, "INACTIVE")).rejects.toMatchObject({ status: 409 });
      await expect(deleteUser(actor, last.id)).rejects.toMatchObject({ status: 409 });
      await expect(
        updateUser(actor, last.id, {
          name: last.name,
          email: last.email,
          phone: null,
          roleId: viewerRoleId,
          status: "ACTIVE",
          language: "EN",
          regionScope: "ALL",
          regionIds: [],
        }),
      ).rejects.toMatchObject({ status: 409 });
    } finally {
      await db.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: "ACTIVE" } });
    }
  });

  it("an Admin can't change a Super Admin account", async () => {
    await actAs(await makeUser("Admin"));
    const sa = await makeUser("Super Admin");
    expect((await call(resetPassword, { method: "POST", params: { id: sa.id } })).status).toBe(403);
  });
});

describe("user actions", () => {
  it("reset password bumps sessionVersion and logs without the password", async () => {
    await actAs(await makeUser("Admin"));
    const target = await makeUser("Viewer");
    const res = await call(resetPassword, { method: "POST", params: { id: target.id } });
    expect(res.status).toBe(200);
    const fresh = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(fresh.sessionVersion).toBe(target.sessionVersion + 1);
    expect(fresh.mustChangePassword).toBe(true);
    const log = await lastLog({ subjectId: target.id, action: "password_reset" });
    expect(JSON.stringify(log)).not.toContain(res.body.temporaryPassword);
  });

  it("unlock clears the lock", async () => {
    await actAs(await makeUser("Admin"));
    const target = await makeUser("Viewer", {
      status: "LOCKED",
      lockedUntil: new Date(Date.now() + 600_000),
      failedLoginAttempts: 5,
    });
    const res = await call(unlock, { method: "POST", params: { id: target.id } });
    expect(res.body.data.status).toBe("ACTIVE");
    expect((await lastLog({ subjectId: target.id }))?.action).toBe("unlocked");
  });

  it("delete is a soft delete that keeps the activity log", async () => {
    await actAs(await makeUser("Admin"));
    const target = await makeUser("Viewer");
    await call(userRoute.DELETE, { method: "DELETE", params: { id: target.id } });
    const row = await db.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(row.deletedAt).not.toBeNull();
    expect((await call(userRoute.GET, { params: { id: target.id } })).status).toBe(404);
    const list = await call(usersRoute.GET, { url: `/api/users?search=${encodeURIComponent(target.email)}` });
    expect(list.body.data).toHaveLength(0);
    expect(await lastLog({ subjectId: target.id, action: "deleted" })).not.toBeNull();
  });

  it("update writes only changed fields to the log", async () => {
    await actAs(await makeUser("Admin"));
    const target = await makeUser("Viewer");
    await call(userRoute.PATCH, {
      method: "PATCH",
      params: { id: target.id },
      body: editUser({ name: "Changed Name", email: target.email, roleId: viewerRoleId }),
    });
    const log = await lastLog({ subjectId: target.id, action: "updated" });
    expect(log?.changes).toEqual({ name: { old: target.name, new: "Changed Name" } });
  });

  it("lists with search, filters, sorting and pagination", async () => {
    await actAs(await makeUser("Admin"));
    const res = await call(usersRoute.GET, { url: "/api/users?perPage=2&page=1&sort=name&direction=asc" });
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ page: 1, perPage: 2 });
    expect(res.body.meta.total).toBeGreaterThan(2);
    const big = await call(usersRoute.GET, { url: "/api/users?perPage=500" });
    expect(big.body.meta.perPage).toBe(100);
    const filtered = await call(usersRoute.GET, { url: `/api/users?roleId=${viewerRoleId}` });
    expect(filtered.body.data.every((u: { role: { id: string } }) => u.role.id === viewerRoleId)).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
  });
});
