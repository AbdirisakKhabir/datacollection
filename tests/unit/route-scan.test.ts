import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Security checklist (spec Phase 6 §7.3): every Route Handler checks
 * permissions, or is on the documented public list.
 */
const API = path.resolve(import.meta.dirname, "../../src/app/api");

/** Public on purpose (documented in docs/guides/security-checklist.md). */
const PUBLIC = [
  /^public\//, // the public survey page's API (token in the URL)
  /^auth\//, // Auth.js
  /^health\//, // uptime checks, no data
  /^branding\/logo\//, // the organisation logo (login and public pages)
  /^security\/csp-report\//, // browsers post CSP violation reports without a session (rate limited, 10 KB)
];

/** Calls that check who is asking. */
const CHECKS = /serverWrapKeyFor\(|lifecycleRoute\(|verifyLogin\(|requirePermission\(|requireUser\(|resultsContext\(|cronRoute\(|fieldRoute\(|authenticateDevice\(|getCurrentUser\(|verifyPrintToken\(|printToken/;

function routes(dir: string, base = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) return routes(p, `${base}${name}/`);
    return name === "route.ts" ? [base] : [];
  });
}

describe("API route permissions", () => {
  const all = routes(API);

  it("finds the Route Handlers", () => {
    expect(all.length).toBeGreaterThan(80);
  });

  it("every handler checks permissions or is on the public list", () => {
    const unchecked = all.filter((r) => {
      if (PUBLIC.some((re) => re.test(r))) return false;
      return !CHECKS.test(readFileSync(path.join(API, r, "route.ts"), "utf8"));
    });
    expect(unchecked).toEqual([]);
  });

  it("cron endpoints all use cronRoute (CRON_SECRET + tracking)", () => {
    for (const r of all.filter((x) => x.startsWith("cron/"))) {
      expect(readFileSync(path.join(API, r, "route.ts"), "utf8"), r).toMatch(/cronRoute\(/);
    }
  });
});
