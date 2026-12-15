import { describe, expect, it } from "vitest";
import { comparePair, flatten, placeholders, unusedKeys } from "../../scripts/i18n-check";

describe("i18n:check", () => {
  it("finds a missing Somali key, an empty one and different placeholders", () => {
    const en = flatten({ a: { b: "Hello {name}", c: "Save" }, d: "{count, plural, one {# day} other {# days}}" });
    const so = flatten({ a: { b: "Salaan {magac}", c: "" }, d: "{count} maalmood" });
    const problems = comparePair(en, flatten({ ...Object.fromEntries([]) }), "en.json", "so.json");
    expect(problems).toContain('so.json is missing "a.b"');
    const diff = comparePair(en, so, "en.json", "so.json");
    expect(diff).toContain('so.json "a.c" is empty');
    expect(diff.some((p) => p.startsWith('"a.b" placeholders differ'))).toBe(true);
    expect(diff.some((p) => p.startsWith('"d"'))).toBe(false);
  });

  it("reads placeholder names", () => {
    expect(placeholders("{n} of {total}")).toEqual(["n", "total"]);
    expect(placeholders("{count, plural, one {# x} other {# xs}}")).toEqual(["count"]);
  });

  it("finds keys no source uses, but not dynamic ones", () => {
    const src = 't("title"); t(`statuses.${s}`); msg("api.saved")';
    expect(unusedKeys(["x.title", "x.statuses.LIVE", "api.saved", "x.forgotten"], src)).toEqual(["x.forgotten"]);
  });
});
