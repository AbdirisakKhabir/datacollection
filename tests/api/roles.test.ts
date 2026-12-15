import { describe, expect, it } from "vitest";
import * as rolesRoute from "@/app/api/roles/route";
import * as roleRoute from "@/app/api/roles/[id]/route";
import { PUT as putPermissions } from "@/app/api/roles/[id]/permissions/route";
import { GET as getMatrix } from "@/app/api/permissions/matrix/route";
import { db } from "@/server/db";
import { actAs, call, lastLog, makeUser, roleId } from "../helpers";

async function newRole(name = `Role ${Math.random().toString(36).slice(2, 8)}`) {
  await actAs(await makeUser("Super Admin"));
  const res = await call(rolesRoute.POST, { method: "POST", body: { name, description: "Test" } });
  expect(res.status).toBe(201);
  return res.body.data as { id: string; name: string };
}

describe("role endpoints", () => {
  it("each endpoint returns 403 without its permission", async () => {
    const role = await newRole();
    await actAs(await makeUser("Admin")); // Admin has roles.view only
    expect((await call(rolesRoute.GET)).status).toBe(200);
    expect((await call(roleRoute.GET, { params: { id: role.id } })).status).toBe(200);
    expect((await call(getMatrix)).status).toBe(200);
    expect((await call(rolesRoute.POST, { method: "POST", body: { name: "X role" } })).status).toBe(403);
    expect((await call(roleRoute.PATCH, { method: "PATCH", params: { id: role.id }, body: { name: "Y" } })).status).toBe(403);
    expect((await call(putPermissions, { method: "PUT", params: { id: role.id }, body: { permissions: [] } })).status).toBe(403);
    expect((await call(roleRoute.DELETE, { method: "DELETE", params: { id: role.id } })).status).toBe(403);

    await actAs(await makeUser("Viewer"));
    expect((await call(rolesRoute.GET)).status).toBe(403);
    expect((await call(getMatrix)).status).toBe(403);
  });

  it("lists roles with user and permission counts", async () => {
    await actAs(await makeUser("Super Admin"));
    const res = await call(rolesRoute.GET);
    const sa = res.body.data.find((r: { name: string }) => r.name === "Super Admin");
    expect(sa).toMatchObject({ isLocked: true, isSystem: true, permissionsCount: 41 });
    expect(sa.usersCount).toBeGreaterThan(0);
  });

  it("role names must be unique", async () => {
    const role = await newRole();
    const res = await call(rolesRoute.POST, { method: "POST", body: { name: role.name } });
    expect(res.status).toBe(422);
    expect(res.body.errors.name).toBeDefined();
  });

  it("copies permissions from another role", async () => {
    await actAs(await makeUser("Super Admin"));
    const res = await call(rolesRoute.POST, {
      method: "POST",
      body: { name: `Copy ${Date.now()}`, copyFromRoleId: await roleId("Field Agent") },
    });
    expect(res.body.data.permissions).toEqual(
      ["dashboard.view", "field_assignments.view", "responses.create", "responses.view", "surveys.view"],
    );
  });

  it("saving surveys.create without surveys.view stores both", async () => {
    const role = await newRole();
    const res = await call(putPermissions, {
      method: "PUT",
      params: { id: role.id },
      body: { permissions: ["surveys.create"] },
    });
    expect(res.status).toBe(200);
    expect(res.body.permissions).toEqual(["surveys.create", "surveys.view"]);
    const log = await lastLog({ subjectId: role.id, action: "permissions_updated" });
    expect(log?.changes).toEqual({ added: ["surveys.create", "surveys.view"], removed: [] });
    expect(log?.description).toBe(`Changed permissions for ${role.name} (+2, −0)`);
  });

  it("rejects unknown permission names", async () => {
    const role = await newRole();
    const res = await call(putPermissions, {
      method: "PUT",
      params: { id: role.id },
      body: { permissions: ["surveys.view", "surveys.export", "made.up"] },
    });
    expect(res.status).toBe(422);
    expect(res.body.errors.permissions).toHaveLength(2);
  });

  it("Super Admin role can't be updated, re-permissioned or deleted", async () => {
    await actAs(await makeUser("Super Admin"));
    const id = await roleId("Super Admin");
    expect((await call(roleRoute.PATCH, { method: "PATCH", params: { id }, body: { name: "Boss" } })).status).toBe(403);
    expect((await call(putPermissions, { method: "PUT", params: { id }, body: { permissions: [] } })).status).toBe(403);
    expect((await call(roleRoute.DELETE, { method: "DELETE", params: { id } })).status).toBe(403);
  });

  it("system roles can be edited but not deleted", async () => {
    await actAs(await makeUser("Super Admin"));
    const id = await roleId("Viewer");
    expect((await call(roleRoute.DELETE, { method: "DELETE", params: { id } })).status).toBe(403);
  });

  it("a role with users can't be deleted (409)", async () => {
    const role = await newRole();
    for (let i = 0; i < 4; i++) {
      await db.user.create({
        data: { name: `M ${i}`, email: `m${i}-${role.id}@test.local`, passwordHash: "x", roleId: role.id },
      });
    }
    const res = await call(roleRoute.DELETE, { method: "DELETE", params: { id: role.id } });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: "This role has 4 users. Move them to another role first." });
  });

  it("renames and deletes custom roles with log entries", async () => {
    const role = await newRole();
    const renamed = await call(roleRoute.PATCH, {
      method: "PATCH",
      params: { id: role.id },
      body: { name: `${role.name} 2`, description: "Test" },
    });
    expect(renamed.status).toBe(200);
    expect((await lastLog({ subjectId: role.id }))?.description).toBe(
      `Renamed role ${role.name} to ${role.name} 2`,
    );
    expect((await call(roleRoute.DELETE, { method: "DELETE", params: { id: role.id } })).status).toBe(200);
    expect((await lastLog({ subjectId: role.id }))?.action).toBe("deleted");
  });

  it("changed permissions apply on the next request", async () => {
    const role = await newRole();
    const member = await db.user.create({
      data: { name: "Member", email: `member-${role.id}@test.local`, passwordHash: "x", roleId: role.id, mustChangePassword: false },
    });
    const { GET: listUsers } = await import("@/app/api/users/route");
    await actAs(member);
    expect((await call(listUsers)).status).toBe(403);

    await actAs(await makeUser("Super Admin"));
    const res = await call(putPermissions, { method: "PUT", params: { id: role.id }, body: { permissions: ["users.view"] } });
    expect(res.body.usersAffected).toBe(1);

    await actAs(member);
    expect((await call(listUsers)).status).toBe(200);
  });
});
