import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { forbiddenMessage } from "@/server/authorize";
import { ROUTES, type Method } from "@/server/route-registry";
import { db } from "@/server/db";
import { DEFAULT_ROLES } from "@/server/default-roles";
import { isValidPermission, type Permission } from "@/server/access";
import { actAs, makeUser, resetRateLimits } from "../helpers";

/**
 * Phase 7 §4.5: every Route Handler × every seeded role. The registry must
 * match the files; a role without the permission gets 403, a role with it
 * never gets the permission error (it may get 404/422/409 for the fake input).
 */
const API = path.resolve(import.meta.dirname, "../../src/app/api");
const FAKE_ID = "cfakefakefakefakefakefake";

function files(dir: string, base = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return files(p, `${base}/${name}`);
    return name === "route.ts" ? [base] : [];
  });
}

function methodsIn(file: string): Method[] {
  const s = readFileSync(file, "utf8");
  if (/export const \{ GET, POST \} = handlers/.test(s)) return ["GET", "POST"];
  return [...s.matchAll(/export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1] as Method);
}

/** POST/PUT/… whose empty-body call would really do something for a role that may: only the 403 side is checked. */
const SIDE_EFFECTS = new Set(["POST /api/security/access-reviews", "POST /api/settings/email/test", "POST /api/account/sessions/revoke-others"]);

async function callRoute(p: string, method: Method) {
  const mod = (await import(/* @vite-ignore */ path.join(API, p.slice(4), "route.ts"))) as Record<string, (req: NextRequest, ctx: unknown) => Promise<Response>>;
  const params = Object.fromEntries([...p.matchAll(/\[(?:\.\.\.)?(\w+)\]/g)].map((m) => [m[1], m[1] === "token" ? "nope" : m[1] === "key" ? "q_x" : m[1] === "group" ? "general" : FAKE_ID]));
  const url = `http://localhost${p.replace(/\[(?:\.\.\.)?(\w+)\]/g, (_, k) => params[k])}`;
  const req = new NextRequest(url, { method, headers: { "content-type": "application/json" }, body: method === "GET" || method === "DELETE" ? undefined : "{}" });
  const res = await mod[method](req, { params: Promise.resolve(params) });
  const text = await res.text();
  let body: { message?: string; code?: string } = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, body };
}

describe("route registry", () => {
  it("lists exactly the Route Handlers in src/app/api, with their methods", () => {
    const actual = files(API).flatMap((p) => methodsIn(path.join(API, p, "route.ts")).map((m) => `${m} /api${p}`)).sort();
    const listed = ROUTES.map(([p, m]) => `${m} ${p}`).sort();
    expect(actual.filter((x) => !listed.includes(x)), "handlers missing from src/server/route-registry.ts").toEqual([]);
    expect(listed.filter((x) => !actual.includes(x)), "registry entries without a handler").toEqual([]);
  });

  it("uses only real permissions", () => {
    for (const [, , access] of ROUTES) if (!["user", "device", "cron", "public"].includes(access)) expect(isValidPermission(access), access).toBe(true);
  });
});

describe("authorization matrix: every endpoint × every role", () => {
  const roles = DEFAULT_ROLES.map((r) => r.name);
  const users = new Map<string, { id: string }>();
  const grants = new Map<string, Set<string>>();

  beforeAll(async () => {
    for (const name of roles) {
      users.set(name, await makeUser(name));
      const role = await db.role.findUniqueOrThrow({ where: { name }, include: { permissions: { include: { permission: true } } } });
      grants.set(name, new Set(role.isLocked ? ["*"] : role.permissions.map((p) => p.permission.name)));
    }
  });
  beforeEach(() => resetRateLimits());

  const protectedRoutes = ROUTES.filter(([, , a]) => !["user", "device", "cron", "public"].includes(a));

  for (const role of ["Super Admin", "Admin", "Survey Manager", "Field Agent", "Viewer"]) {
    it(`${role}: 403 exactly where the permission is missing`, async () => {
      await actAs(users.get(role)!);
      const wrong: string[] = [];
      for (const [p, method, access] of protectedRoutes) {
        const has = grants.get(role)!.has("*") || grants.get(role)!.has(access);
        if (has && SIDE_EFFECTS.has(`${method} ${p}`)) continue;
        const res = await callRoute(p, method);
        const permissionDenied = res.status === 403 && res.body.message === forbiddenMessage(access as Permission);
        if (!has && res.status !== 403) wrong.push(`${method} ${p}: expected 403, got ${res.status}`);
        if (has && (permissionDenied || res.status === 401)) wrong.push(`${method} ${p}: has ${access} but got ${res.status}`);
      }
      expect(wrong).toEqual([]);
    }, 300_000);
  }

  it("signed-out callers get 401 from every endpoint that needs a user", async () => {
    await actAs(null);
    const wrong: string[] = [];
    // Signing out without a session is harmless (nothing to end) and answers 200.
    for (const [p, method, access] of ROUTES.filter(([pp, , a]) => a !== "public" && a !== "device" && a !== "cron" && pp !== "/api/me/logout")) {
      const res = await callRoute(p, method);
      if (res.status !== 401) wrong.push(`${method} ${p} (${access}): ${res.status}`);
    }
    expect(wrong).toEqual([]);
  }, 300_000);

  it("device and cron endpoints refuse calls without a token or secret", async () => {
    const wrong: string[] = [];
    for (const [p, method] of ROUTES.filter(([, , a]) => a === "device" || a === "cron")) {
      if (p === "/api/field/register") continue;
      const res = await callRoute(p, method);
      if (res.status !== 401 && res.status !== 422) wrong.push(`${method} ${p}: ${res.status}`);
    }
    expect(wrong).toEqual([]);
  }, 120_000);
});
