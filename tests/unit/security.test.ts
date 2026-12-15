import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { blindIndex, decrypt, decryptBuffer, encrypt, encryptBuffer, isEncrypted, keyIdOf, parseKeyRing } from "@/server/security/crypto/keys";
import { phoneColumns, phoneHash, readPhone } from "@/server/security/crypto/field-crypto";
import { checkPassword } from "@/shared/password-strength";
import * as d from "@/server/security/detectors";
import { canonical, newLogId, rowHash, verifyRows, type ChainFields } from "@/server/security/log-chain";
import { safeCsvRow, safeCsvValue, safeXlsxValue } from "@/server/security/spreadsheet-safe";
import { checkLogo, checkSpreadsheet, cleanSvg, jsonDepth, parseGeoJson } from "@/server/security/uploads";
import { strictDeep } from "@/server/security/strict";
import { buildCsp, permissionsPolicy } from "@/server/security/csp";
import { checkOrigin } from "@/server/security/csrf";
import { NextRequest } from "next/server";

const key = () => randomBytes(32).toString("base64");

describe("encryption key ring (§5.1)", () => {
  const k1 = key();
  const k2 = key();
  const old = parseKeyRing(`k1:${k1}`);
  const rotated = parseKeyRing(`k2:${k2},k1:${k1}`);

  it("encrypts with the current key and decrypts", () => {
    const v = encrypt("+252634000123", rotated);
    expect(v.startsWith("k2:")).toBe(true);
    expect(keyIdOf(v)).toBe("k2");
    expect(isEncrypted(v)).toBe(true);
    expect(decrypt(v, rotated)).toBe("+252634000123");
  });

  it("reads values written with an old key", () => {
    const v = encrypt("secret", old);
    expect(decrypt(v, rotated)).toBe("secret");
  });

  it("fails with the wrong key and on tampered ciphertext", () => {
    const v = encrypt("secret", old);
    expect(() => decrypt(v, parseKeyRing(`k1:${key()}`))).toThrow();
    const raw = Buffer.from(v.slice(3), "base64url");
    raw[raw.length - 1] ^= 1;
    expect(() => decrypt(`k1:${raw.toString("base64url")}`, old)).toThrow();
    expect(() => decrypt(v, parseKeyRing(`k9:${key()}`))).toThrow(/k1/);
  });

  it("refuses bad key rings", () => {
    expect(() => parseKeyRing("k1:short")).toThrow(/32 bytes/);
    expect(() => parseKeyRing(`x1:${key()}`)).toThrow();
    expect(() => parseKeyRing(`k1:${key()},k1:${key()}`)).toThrow(/twice/);
  });

  it("encrypts files; plain files from before still read", () => {
    const data = Buffer.from("report file");
    const enc = encryptBuffer(data, rotated);
    expect(enc.includes(data)).toBe(false);
    expect(decryptBuffer(enc, rotated).toString()).toBe("report file");
    expect(decryptBuffer(data, rotated).toString()).toBe("report file");
  });
});

describe("phone numbers (§5.2)", () => {
  it("the same number in different formats gives the same hash", () => {
    const h = phoneHash("+252634000123");
    expect(phoneHash("0634000123")).toBe(h);
    expect(phoneHash("063 4000 123")).toBe(h);
    expect(phoneHash("634000123")).toBe(h);
    expect(phoneHash("+252634000124")).not.toBe(h);
    expect(blindIndex("x", Buffer.alloc(32, 1))).not.toBe(blindIndex("x", Buffer.alloc(32, 2)));
  });

  it("stores encrypted value, hash and last 4 digits only", () => {
    const c = phoneColumns("063 4000 123");
    expect(c.phoneEnc).not.toContain("4000123");
    expect(c.phoneLast4).toBe("0123");
    expect(readPhone(c)).toBe("+252634000123");
    expect(phoneColumns(null)).toEqual({ phoneEnc: null, phoneHash: null, phoneLast4: null });
  });
});

describe("password rules (§3.2)", () => {
  const rules = { minLength: 10, minScore: 3, name: "Hodan Ali", email: "hodan.ali@telesom.net" };
  it("length", () => {
    expect(checkPassword("Short1!", rules).problems).toContain("tooShort");
    expect(checkPassword("x".repeat(129), rules).problems).toContain("tooLong");
  });
  it("common passwords", () => {
    expect(checkPassword("password123", rules).problems).toContain("tooCommon");
    expect(checkPassword("qwerty123456", rules).problems).toContain("tooCommon");
  });
  it("name, email and the company inside", () => {
    expect(checkPassword("hodan-river-lamp-9", rules).problems).toContain("containsName");
    expect(checkPassword("Telesom-River-Lamp-9", rules).problems).toContain("containsCompany");
  });
  it("accepts a strong passphrase", () => {
    expect(checkPassword("Quiet-Harbor-Lamp-47", rules)).toMatchObject({ ok: true });
    expect(checkPassword("correct horse battery staple", rules).ok).toBe(true);
  });
});

describe("detectors (§8.1)", () => {
  const now = new Date("2026-11-24T10:00:00Z");
  it("BRUTE_FORCE_SPRAY: 10+ accounts from one IP in 15 minutes", () => {
    const f = (i: number, ip = "1.2.3.4") => ({ ip, account: `user${i}@x`, at: new Date(now.getTime() - 60_000) });
    expect(d.bruteForceSpray(Array.from({ length: 10 }, (_, i) => f(i)), { accounts: 10, windowMinutes: 15 }, now)).toHaveLength(1);
    expect(d.bruteForceSpray(Array.from({ length: 9 }, (_, i) => f(i)), { accounts: 10, windowMinutes: 15 }, now)).toHaveLength(0);
    expect(d.bruteForceSpray([...Array.from({ length: 10 }, () => f(1))], { accounts: 10, windowMinutes: 15 }, now)).toHaveLength(0);
  });
  it("BRUTE_FORCE_ACCOUNT", () => {
    expect(d.bruteForceAccount({ userId: "u", name: "A", ip: null, failures: 5, at: now }).severity).toBe("MEDIUM");
  });
  it("LOGIN_UNUSUAL_TIME: admins between 23:00 and 05:00 local time", () => {
    const at = (h: number) => new Date(Date.UTC(2026, 10, 24, (h - 3 + 24) % 24));
    const limits = { startHour: 23, endHour: 5, timeZone: "Africa/Mogadishu" };
    expect(d.loginUnusualTime({ userId: "u", name: "A", roleName: "Admin", ip: null, at: at(2) }, limits)).not.toBeNull();
    expect(d.loginUnusualTime({ userId: "u", name: "A", roleName: "Admin", ip: null, at: at(10) }, limits)).toBeNull();
    expect(d.loginUnusualTime({ userId: "u", name: "A", roleName: "Viewer", ip: null, at: at(2) }, limits)).toBeNull();
  });
  it("NEW_COUNTRY", () => {
    expect(d.newCountry({ userId: "u", name: "A", ip: "x", country: "KE", seen: ["SO"] })).not.toBeNull();
    expect(d.newCountry({ userId: "u", name: "A", ip: "x", country: "SO", seen: ["SO"] })).toBeNull();
    expect(d.newCountry({ userId: "u", name: "A", ip: "x", country: "KE", seen: [] })).toBeNull();
  });
  it("PRIVILEGE_GRANTED", () => {
    expect(d.privilegeGranted({ kind: "role", actorId: "a", by: "A", target: "B", roleName: "Admin" })?.severity).toBe("HIGH");
    expect(d.privilegeGranted({ kind: "role", actorId: "a", by: "A", target: "B", roleName: "Viewer" })).toBeNull();
    expect(d.privilegeGranted({ kind: "permissions", actorId: "a", by: "A", target: "R", roleName: "R", added: ["settings.update"] })).not.toBeNull();
    expect(d.privilegeGranted({ kind: "permissions", actorId: "a", by: "A", target: "R", roleName: "R", added: ["surveys.view"] })).toBeNull();
  });
  it("LARGE_EXPORT and MASS_DELETE", () => {
    expect(d.largeExport({ userId: "u", name: "A", rows: 10_001, exportsLastHour: 1, at: now }, { rows: 10_000, perHour: 5 })).not.toBeNull();
    expect(d.largeExport({ userId: "u", name: "A", rows: 10, exportsLastHour: 6, at: now }, { rows: 10_000, perHour: 5 })).not.toBeNull();
    expect(d.largeExport({ userId: "u", name: "A", rows: 10, exportsLastHour: 5, at: now }, { rows: 10_000, perHour: 5 })).toBeNull();
    expect(d.massDelete({ userId: "u", name: "A", deletedLastHour: 51, at: now }, 50)?.severity).toBe("HIGH");
    expect(d.massDelete({ userId: "u", name: "A", deletedLastHour: 50, at: now }, 50)).toBeNull();
  });
  it("SECURITY_SETTING_CHANGED", () => {
    expect(d.securitySettingChanged({ actorId: "a", by: "A", group: "retention", keys: ["retention.phoneMonths"], at: now })).not.toBeNull();
    expect(d.securitySettingChanged({ actorId: "a", by: "A", group: "general", keys: ["org.name"], at: now })).toBeNull();
  });
  it("FIELD_DEVICE_ABUSE: blocked device calling, or two far places within minutes", () => {
    const limits = { blockedCalls: 3, speedKmh: 300, minKm: 50 };
    expect(d.fieldDeviceAbuse({ deviceId: "d", deviceName: "P", userId: "u", blockedCalls: 3, points: [] }, limits)).not.toBeNull();
    const hargeisa = { lat: 9.56, lng: 44.06 };
    const burao = { lat: 9.52, lng: 45.53 };
    expect(d.fieldDeviceAbuse({ deviceId: "d", deviceName: "P", userId: "u", blockedCalls: 0, points: [{ ...hargeisa, at: now }, { ...burao, at: new Date(now.getTime() + 10 * 60_000) }] }, limits)).not.toBeNull();
    expect(d.fieldDeviceAbuse({ deviceId: "d", deviceName: "P", userId: "u", blockedCalls: 0, points: [{ ...hargeisa, at: now }, { ...burao, at: new Date(now.getTime() + 4 * 3_600_000) }] }, limits)).toBeNull();
  });
  it("PUBLIC_ABUSE, LOG_CHAIN_BROKEN, JOB_TAMPERING", () => {
    const limits = { factor: 5, botFailures: 50, minStarts: 50 };
    expect(d.publicAbuse({ surveyId: "s", code: "S", startsLastHour: 300, normalPerHour: 20, botFailuresLastHour: 0 }, limits)).not.toBeNull();
    expect(d.publicAbuse({ surveyId: "s", code: "S", startsLastHour: 60, normalPerHour: 20, botFailuresLastHour: 0 }, limits)).toBeNull();
    expect(d.publicAbuse({ surveyId: "s", code: "S", startsLastHour: 1, normalPerHour: 1, botFailuresLastHour: 50 }, limits)).not.toBeNull();
    expect(d.logChainBroken({ ok: false, firstBrokenSeq: 7, checked: 6 })?.severity).toBe("CRITICAL");
    expect(d.logChainBroken({ ok: true, firstBrokenSeq: null, checked: 6 })).toBeNull();
    expect(d.jobTampering({ ip: "1.1.1.1", badCalls: 5, at: now }, 5)).not.toBeNull();
    expect(d.jobTampering({ ip: "1.1.1.1", badCalls: 4, at: now }, 5)).toBeNull();
  });
});

describe("activity log chain (§8.3)", () => {
  const make = (n: number) => {
    let prev: string | null = null;
    return Array.from({ length: n }, (_, i) => {
      const r: ChainFields = { id: newLogId(), userId: "u", userName: "Hodan", action: "updated", module: "users", subjectType: null, subjectId: null, subjectLabel: null, description: `Row ${i}`, changes: { b: 1, a: { y: 2, x: [1, "z"] } }, ipAddress: null, userAgent: null, createdAt: new Date(1_800_000_000_000 + i) };
      const hash = rowHash(r, prev);
      const row = { ...r, seq: i + 1, prevHash: prev, hash };
      prev = hash;
      return row;
    });
  };
  it("builds and verifies; JSON key order doesn't matter", () => {
    expect(canonical({ b: 1, a: 2 })).toBe(canonical({ a: 2, b: 1 }));
    expect(verifyRows(make(5), null)).toMatchObject({ ok: true });
    expect(newLogId()).toMatch(/^c[a-z0-9]{24}$/);
  });
  it("a changed, removed or inserted row breaks the chain at that row", () => {
    const rows = make(5);
    rows[2] = { ...rows[2], description: "edited" };
    expect(verifyRows(rows, null)).toMatchObject({ ok: false, brokenSeq: 3 });
    const removed = make(5);
    removed.splice(1, 1);
    expect(verifyRows(removed, null)).toMatchObject({ ok: false, brokenSeq: 3 });
    const unhashed = make(3);
    unhashed[1] = { ...unhashed[1], hash: null as unknown as string };
    expect(verifyRows(unhashed, null).ok).toBe(false);
  });
});

describe("spreadsheet safety (§6.4)", () => {
  it("neutralises formulas in CSV", () => {
    for (const v of ["=HYPERLINK(\"x\")", "+1", "-2+3", "@SUM(A1)", "\tx", "\rx"]) expect(safeCsvValue(v)).toBe(`'${v}`);
    expect(safeCsvValue("hello")).toBe("hello");
    expect(safeCsvValue(-5)).toBe(-5);
    expect(safeCsvRow({ a: "=1", b: 2 })).toEqual({ a: "'=1", b: 2 });
  });
  it("XLSX never gets a formula object from data", () => {
    expect(safeXlsxValue({ formula: "1+1", result: 2 })).toBe("2");
    expect(safeXlsxValue("=1+1")).toBe("=1+1");
  });
});

describe("safe uploads (§6.3)", () => {
  const png = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");
  it("a PNG renamed .svg is refused; a real PNG passes", async () => {
    await expect(checkLogo(png, "image/svg+xml")).rejects.toMatchObject({ status: 422 });
    await expect(checkLogo(png, "image/png")).resolves.toMatchObject({ type: "image/png" });
  });
  it("an SVG with a script is refused; a clean one passes", async () => {
    await expect(checkLogo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "image/svg+xml")).rejects.toMatchObject({ status: 422 });
    await expect(checkLogo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><rect/></svg>'), "image/svg+xml")).rejects.toMatchObject({ status: 422 });
    expect(() => cleanSvg('<svg><a href="https://evil.example">x</a></svg>')).toThrow();
    const ok = await checkLogo(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#465fff"/></svg>'), "image/svg+xml");
    expect(ok.type).toBe("image/svg+xml");
  });
  it("too-deep GeoJSON is refused", () => {
    const deep = `${"[".repeat(40)}${"]".repeat(40)}`;
    expect(jsonDepth(deep)).toBe(40);
    expect(() => parseGeoJson(`{"type":"FeatureCollection","features":${deep}}`)).toThrow();
    const square = [[[0, 0], [1, 0], [1, 1], [0, 0]]];
    expect(parseGeoJson(JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { code: "MJ" }, geometry: { type: "Polygon", coordinates: square } }] })).features).toHaveLength(1);
  });
  it("an .xlsm file or a workbook with macros is refused", async () => {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("a").addRow(["x"]);
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());
    await expect(checkSpreadsheet(xlsx, "t.xlsx")).resolves.toBeUndefined();
    await expect(checkSpreadsheet(xlsx, "t.xlsm")).rejects.toMatchObject({ status: 422 });
    await expect(checkSpreadsheet(Buffer.concat([xlsx, Buffer.from("xl/vbaProject.bin")]), "t.xlsx")).rejects.toMatchObject({ status: 422 });
    await expect(checkSpreadsheet(png, "t.xlsx")).rejects.toMatchObject({ status: 422 });
  });
});

describe("strict request bodies (§6.1)", () => {
  const schema = z.object({ name: z.string(), items: z.array(z.object({ k: z.string() })), opt: z.object({ a: z.number() }).optional() }).refine((v) => v.name !== "x", "no x");
  it("refuses unknown fields at any depth and keeps refinements", () => {
    const s = strictDeep(schema);
    expect(s.safeParse({ name: "a", items: [{ k: "1" }] }).success).toBe(true);
    expect(s.safeParse({ name: "a", items: [], extra: 1 }).error?.issues[0].code).toBe("unrecognized_keys");
    expect(s.safeParse({ name: "a", items: [{ k: "1", z: 1 }] }).success).toBe(false);
    expect(s.safeParse({ name: "a", items: [], opt: { a: 1, b: 2 } }).success).toBe(false);
    expect(s.safeParse({ name: "x", items: [] }).success).toBe(false);
  });
});

describe("browser protection (§7)", () => {
  it("dashboard CSP: nonce + strict-dynamic, no inline scripts, frames off", () => {
    const csp = buildCsp("dashboard", { nonce: "abc", isDev: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("public page: embedding sites from settings; Turnstile only when used", () => {
    expect(buildCsp("public", { nonce: "n", isDev: false, embedOrigins: ["https://telesom.net"] })).toContain("frame-ancestors 'self' https://telesom.net");
    expect(buildCsp("public", { nonce: "n", isDev: false })).not.toContain("challenges.cloudflare.com");
    expect(buildCsp("public", { nonce: "n", isDev: false, turnstile: true })).toContain("challenges.cloudflare.com");
  });
  it("field app: nothing from other sites; geolocation only there", () => {
    expect(buildCsp("field", { nonce: "n", isDev: false })).not.toMatch(/https:\/\//);
    expect(permissionsPolicy("field")).toContain("geolocation=(self)");
    expect(permissionsPolicy("dashboard")).toContain("geolocation=()");
    expect(permissionsPolicy("dashboard")).toContain("camera=()");
  });
});

describe("cross-site requests (§6.2)", () => {
  const req = (headers: Record<string, string>) => new NextRequest("http://app.local/api/users", { method: "POST", headers: { host: "app.local", ...headers } });
  it("a cookie-carrying request must come from this site", () => {
    const cookie = "authjs.session-token=x";
    expect(checkOrigin(req({ cookie, origin: "http://app.local" }))).toBe(true);
    expect(checkOrigin(req({ cookie, origin: "https://evil.example" }))).toBe(false);
    expect(checkOrigin(req({ cookie, referer: "http://app.local/admin" }))).toBe(true);
    expect(checkOrigin(req({ cookie }))).toBe(false);
    expect(checkOrigin(req({ origin: "https://evil.example" }))).toBe(true); // no session cookie: the permission checks answer 401
  });
});
