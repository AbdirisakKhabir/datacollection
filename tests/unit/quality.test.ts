import { describe, expect, it } from "vitest";
import {
  checkDuplicateDevice,
  checkDuplicatePhone,
  checkGibberish,
  checkSameIpBurst,
  checkStraightLining,
  checkTooFast,
  looksLikeGibberish,
  type Say,
} from "@/server/quality/checks";

const say: Say = (code, p) => `${code} ${JSON.stringify(p)}`;

describe("quality checks", () => {
  it("TOO_FAST uses the survey minimum, else 3 s per answered question", () => {
    expect(checkTooFast(21, 7, 60, say)).toMatchObject({ code: "TOO_FAST", reason: 'TOO_FAST {"seconds":21,"min":60}' });
    expect(checkTooFast(70, 7, 60, say)).toBeNull();
    expect(checkTooFast(15, 7, null, say)?.reason).toContain('"min":21');
    expect(checkTooFast(25, 7, null, say)).toBeNull();
  });

  it("duplicates point at the other response", () => {
    expect(checkDuplicatePhone(412, say)?.reason).toContain("R-000412");
    expect(checkDuplicatePhone(null, say)).toBeNull();
    expect(checkDuplicateDevice(398, say)?.code).toBe("DUPLICATE_DEVICE");
  });

  it("SAME_IP_BURST from 5 per hour", () => {
    expect(checkSameIpBurst(4, say)).toBeNull();
    expect(checkSameIpBurst(6, say)?.reason).toContain('"count":6');
  });

  it("STRAIGHT_LINING needs 4+ scale questions on the same position", () => {
    const same = Array.from({ length: 7 }, () => ({ type: "RATING" as const, position: 0 }));
    expect(checkStraightLining(same, say)?.reason).toContain('"count":7');
    expect(checkStraightLining(same.slice(0, 3), say)).toBeNull();
    expect(checkStraightLining([...same.slice(0, 3), { type: "NPS", position: 4 }], say)).toBeNull();
    // Text and multiple-choice answers don't count.
    expect(checkStraightLining([...same.slice(0, 3), { type: "TEXT", position: 0 }], say)).toBeNull();
  });

  it("GIBBERISH_TEXT catches repeats, keyboard runs and vowel-less strings", () => {
    for (const bad of ["aaaaaaa", "sdfghjk", "qwertyuiop", "asdfgh asdf", "zxcvbnmlk", "bcdfghkl"]) {
      expect(looksLikeGibberish(bad), bad).toBe(true);
    }
    expect(checkGibberish([{ key: "q_reason", text: "sdfghjk" }], say)?.reason).toContain("q_reason");
  });

  it("does not flag normal Somali or English text", () => {
    for (const ok of [
      "Internetka waa gaabis",
      "Adeegga macaamiisha waa fiican yahay",
      "Shabakadda Hargeysa way fiican tahay laakiin habeenkii way gaabisaa",
      "ZAAD waa adeeg aad u wanaagsan",
      "The network is slow at night",
      "Good",
      "ok",
      "Mahadsanid",
    ]) {
      expect(looksLikeGibberish(ok), ok).toBe(false);
    }
  });
});
