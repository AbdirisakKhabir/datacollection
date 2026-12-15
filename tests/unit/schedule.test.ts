import { describe, expect, it } from "vitest";
import { nextRunAt } from "@/server/analytics/schedule";
import { signPrintToken, verifyPrintToken } from "@/server/report-token";

// Saturday 21 Nov 2026, 09:00 in Somaliland (06:00 UTC).
const now = new Date("2026-11-21T06:00:00Z");

describe("schedule next run (Africa/Mogadishu, stored as UTC)", () => {
  it("daily: later today, or tomorrow when the time has passed", () => {
    expect(nextRunAt({ frequency: "DAILY", timeOfDay: "10:30" }, now)).toEqual(new Date("2026-11-21T07:30:00Z"));
    expect(nextRunAt({ frequency: "DAILY", timeOfDay: "08:00" }, now)).toEqual(new Date("2026-11-22T05:00:00Z"));
    // Exactly now runs next time, not again.
    expect(nextRunAt({ frequency: "DAILY", timeOfDay: "09:00" }, now)).toEqual(new Date("2026-11-22T06:00:00Z"));
  });
  it("weekly: Monday 08:00", () => {
    expect(nextRunAt({ frequency: "WEEKLY", dayOfWeek: 1, timeOfDay: "08:00" }, now)).toEqual(new Date("2026-11-23T05:00:00Z"));
    // Saturday later today, and a week later once it has passed.
    expect(nextRunAt({ frequency: "WEEKLY", dayOfWeek: 6, timeOfDay: "18:00" }, now)).toEqual(new Date("2026-11-21T15:00:00Z"));
    expect(nextRunAt({ frequency: "WEEKLY", dayOfWeek: 6, timeOfDay: "07:00" }, now)).toEqual(new Date("2026-11-28T04:00:00Z"));
  });
  it("monthly: day 1–28, rolling over the year", () => {
    expect(nextRunAt({ frequency: "MONTHLY", dayOfMonth: 28, timeOfDay: "08:00" }, now)).toEqual(new Date("2026-11-28T05:00:00Z"));
    expect(nextRunAt({ frequency: "MONTHLY", dayOfMonth: 1, timeOfDay: "08:00" }, now)).toEqual(new Date("2026-12-01T05:00:00Z"));
    expect(nextRunAt({ frequency: "MONTHLY", dayOfMonth: 1, timeOfDay: "08:00" }, new Date("2026-12-15T00:00:00Z"))).toEqual(new Date("2027-01-01T05:00:00Z"));
  });
  it("local midnight edge: 00:30 Somaliland is 21:30 UTC the day before", () => {
    expect(nextRunAt({ frequency: "DAILY", timeOfDay: "00:30" }, now)).toEqual(new Date("2026-11-21T21:30:00Z"));
  });
});

describe("print token", () => {
  it("valid once, for its report only", () => {
    process.env.AUTH_SECRET ??= "test-secret";
    const token = signPrintToken("rep1", "user1");
    expect(verifyPrintToken(token, "other")).toBeNull();
    expect(verifyPrintToken(token, "rep1")).toMatchObject({ reportId: "rep1", userId: "user1" });
    expect(verifyPrintToken(token, "rep1")).toBeNull(); // one-time
    expect(verifyPrintToken(`${token}x`, "rep1")).toBeNull();
    expect(verifyPrintToken(signPrintToken("rep1", "u", -1), "rep1")).toBeNull(); // expired
  });
});
