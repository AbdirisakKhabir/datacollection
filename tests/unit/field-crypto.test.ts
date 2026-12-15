import "fake-indexeddb/auto";
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { FieldDB, setFieldDb, setMeta, type InterviewLocal } from "@/field/db";
import * as fc from "@/field/crypto";
import { saveInterview } from "@/field/interviews";

/** Phase 7 §5.3: interviews on the phone are unreadable without the PIN or an online login. */
const serverKey = () => randomBytes(32).toString("base64");

function interview(): InterviewLocal {
  const now = new Date().toISOString();
  return {
    localId: crypto.randomUUID(), assignmentId: "a1", surveyId: "s1", versionId: "v1", language: "so",
    respondent: { regionId: "r1", phone: "+252634000123" }, consent: true,
    answers: { q_network: { value: "opt_good", status: "ANSWERED", answeredAt: now } }, path: ["q_network"], step: "summary",
    outcome: "COMPLETED", gpsStart: { lat: 9.56, lng: 44.06, accuracy: 10, at: now }, startedAt: now, syncState: "QUEUED", updatedAt: now,
  };
}

beforeEach(() => {
  fc.lockKey();
  setFieldDb(new FieldDB(`test-${Math.random()}`));
});

describe("field phone encryption", () => {
  it("wraps with the PIN and unwraps with the PIN; a wrong PIN fails", async () => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const w = await fc.wrapWithPin(raw, "1234", 1000);
    expect([...(await fc.unwrapWithPin(w, "1234"))]).toEqual([...raw]);
    await expect(fc.unwrapWithPin(w, "9999")).rejects.toThrow();
  });

  it("wraps with the server key and unwraps with it", async () => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const k = serverKey();
    expect([...(await fc.unwrapWithServerKey(await fc.wrapWithServerKey(raw, k), k))]).toEqual([...raw]);
    await expect(fc.unwrapWithServerKey(await fc.wrapWithServerKey(raw, k), serverKey())).rejects.toThrow();
  });

  it("stores no readable answers; PIN unlock opens them; locking forgets the key", async () => {
    const k = serverKey();
    await fc.afterLogin(k);
    await fc.setPinKey("1234");
    const i = interview();
    await saveInterview(i);
    const { fieldDb } = await import("@/field/db");
    const stored = JSON.stringify(await fieldDb().interviews.get(i.localId));
    expect(stored).not.toContain("opt_good");
    expect(stored).not.toContain("+252634000123");
    expect(stored).not.toContain("44.06");
    expect(stored).toContain("QUEUED"); // the lists still work
    fc.lockKey();
    await expect(fc.decryptInterview(await fieldDb().interviews.get(i.localId))).rejects.toThrow("LOCKED");
    expect(await fc.unlockWithPin("0000")).toBe(false);
    expect(await fc.unlockWithPin("1234")).toBe(true);
    expect((await fc.decryptInterview(await fieldDb().interviews.get(i.localId)))?.answers.q_network.value).toBe("opt_good");
  });

  it("a forgotten PIN: an online login (old device key) opens the data again", async () => {
    const oldKey = serverKey();
    await fc.afterLogin(oldKey);
    await fc.setPinKey("1234");
    const i = interview();
    await saveInterview(i);
    await fc.forgetPinKey(); // 5 wrong PINs, or "Forgot PIN"
    await setMeta("pin", null);
    // Re-login registers the phone again (new key); the old device's key comes from /api/field/unwrap-key.
    await fc.afterLogin(serverKey(), oldKey);
    await fc.setPinKey("5678");
    fc.lockKey();
    expect(await fc.unlockWithPin("5678")).toBe(true);
    const { fieldDb } = await import("@/field/db");
    expect((await fc.decryptInterview(await fieldDb().interviews.get(i.localId)))?.respondent.phone).toBe("+252634000123");
  });

  it("interviews saved before encryption are encrypted at the next unlock", async () => {
    const { fieldDb } = await import("@/field/db");
    const i = interview();
    await fieldDb().interviews.put(i);
    expect(JSON.stringify(await fieldDb().interviews.get(i.localId))).toContain("opt_good");
    expect(await fc.unlockWithPin("2468")).toBe(true); // no keys yet: made now, protected by this PIN
    expect(JSON.stringify(await fieldDb().interviews.get(i.localId))).not.toContain("opt_good");
  });
});
