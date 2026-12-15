// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  checkAfterClose, checkClockWrong, checkLateSync, checkLowAccuracy, checkMoved, checkNoGps, checkOutsideArea, checkPathMismatch, checkSameSpotBurst, correctTime, splitTarget,
} from "@/server/quality/field-checks";
import { checkArea, distanceMeters, formatDistance } from "@/shared/geo";

const say = (k: string, p: Record<string, string | number>) => `${k}:${Object.values(p).join("|")}`;
const HARGEISA = { lat: 9.5624, lng: 44.065 };
const BERBERA = { lat: 10.4396, lng: 45.0143 };
const pt = (lat: number, lng: number, accuracy = 10) => ({ lat, lng, accuracy });

describe("geo", () => {
  it("Hargeisa to Berbera is about 140–150 km", () => {
    const km = distanceMeters(HARGEISA, BERBERA) / 1000;
    expect(km).toBeGreaterThan(138);
    expect(km).toBeLessThan(152);
    expect(distanceMeters(HARGEISA, HARGEISA)).toBe(0);
  });
  it("inside / outside a circle, including the edge", () => {
    const edge = { lat: HARGEISA.lat + 1000 / 111_195, lng: HARGEISA.lng }; // ~1 km north
    const d = distanceMeters(edge, HARGEISA);
    expect(checkArea(edge, HARGEISA, Math.ceil(d)).inside).toBe(true);
    expect(checkArea(edge, HARGEISA, Math.floor(d) - 1)).toMatchObject({ inside: false });
    expect(formatDistance(3240)).toBe("3.2 km");
    expect(formatDistance(450.4)).toBe("450 m");
  });
});

describe("field checks", () => {
  it("NO_GPS only when required and missing", () => {
    expect(checkNoGps("REQUIRED", null, say)?.code).toBe("NO_GPS");
    expect(checkNoGps("OPTIONAL", null, say)).toBeNull();
    expect(checkNoGps("REQUIRED", pt(1, 1), say)).toBeNull();
  });
  it("LOW_GPS_ACCURACY above 100 m", () => {
    expect(checkLowAccuracy(pt(1, 1, 240), say)?.reason).toBe("LOW_GPS_ACCURACY:240");
    expect(checkLowAccuracy(pt(1, 1, 100), say)).toBeNull();
  });
  it("OUTSIDE_AREA with the distance outside the circle", () => {
    const area = { ...HARGEISA, radiusM: 2000, name: "Waaheen market" };
    expect(checkOutsideArea(pt(HARGEISA.lat, HARGEISA.lng), area, say)).toBeNull();
    const far = { lat: HARGEISA.lat + 5200 / 111_195, lng: HARGEISA.lng, accuracy: 10 };
    expect(checkOutsideArea(far, area, say)?.reason).toBe("OUTSIDE_AREA:3.2 km|Waaheen market");
    expect(checkOutsideArea(far, null, say)).toBeNull();
  });
  it("MOVED_DURING_INTERVIEW above 500 m", () => {
    expect(checkMoved(pt(9.5624, 44.065), pt(9.5624 + 1400 / 111_195, 44.065), say)?.reason).toBe("MOVED_DURING_INTERVIEW:1.4 km");
    expect(checkMoved(pt(9.5624, 44.065), pt(9.5624 + 400 / 111_195, 44.065), say)).toBeNull();
  });
  it("SAME_SPOT_BURST: 4+ within 30 minutes", () => {
    const t = Date.parse("2026-12-02T09:00:00Z");
    const m = 60_000;
    expect(checkSameSpotBurst([t, t + 5 * m, t + 10 * m, t + 25 * m, t + 22 * m], say)?.reason).toBe("SAME_SPOT_BURST:5|25");
    expect(checkSameSpotBurst([t, t + 5 * m, t + 40 * m, t + 80 * m], say)).toBeNull();
    expect(checkSameSpotBurst([t, t + m, t + 2 * m], say)).toBeNull();
  });
  it("CLOCK_WRONG above 10 minutes, either way", () => {
    expect(checkClockWrong(7200, say)?.reason).toBe("CLOCK_WRONG:2 hours");
    expect(checkClockWrong(-900, say)?.reason).toBe("CLOCK_WRONG:15 minutes");
    expect(checkClockWrong(600, say)).toBeNull();
    expect(checkClockWrong(null, say)).toBeNull();
  });
  it("PATH_MISMATCH, AFTER_CLOSE, LATE_SYNC (info only)", () => {
    expect(checkPathMismatch(true, say)?.code).toBe("PATH_MISMATCH");
    expect(checkPathMismatch(false, say)).toBeNull();
    const closed = new Date("2026-12-07T12:00:00Z");
    expect(checkAfterClose(new Date("2026-12-07T15:00:00Z"), closed, say)?.reason).toBe("AFTER_CLOSE:3 hours");
    expect(checkAfterClose(new Date("2026-12-07T11:00:00Z"), closed, say)).toBeNull();
    const late = checkLateSync(new Date("2026-12-01T09:00:00Z"), new Date("2026-12-05T09:00:00Z"), say);
    expect(late).toMatchObject({ code: "LATE_SYNC", reason: "LATE_SYNC:4 days", info: true });
    expect(checkLateSync(new Date("2026-12-01T09:00:00Z"), new Date("2026-12-02T09:00:00Z"), say)).toBeNull();
  });
  it("target split and clock correction", () => {
    expect(splitTarget(50, 3)).toEqual([17, 17, 16]);
    expect(splitTarget(300, 6)).toEqual([50, 50, 50, 50, 50, 50]);
    expect(splitTarget(2, 3)).toEqual([1, 1, 0]);
    expect(correctTime(new Date("2026-12-02T11:00:00Z"), 7200)).toEqual(new Date("2026-12-02T09:00:00Z"));
  });
});
