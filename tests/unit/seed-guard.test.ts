import { describe, expect, it } from "vitest";
import { demoAllowed, loadTestAllowed } from "../../prisma/seed-guard";

describe("seed guard", () => {
  it("refuses demo and load-test data in production", () => {
    expect(demoAllowed({ SEED_DEMO: "true", NODE_ENV: "development" })).toBe(true);
    expect(demoAllowed({ SEED_DEMO: "true", NODE_ENV: "production" })).toBe(false);
    expect(demoAllowed({ SEED_DEMO: "true", NODE_ENV: "development", APP_ENV: "production" })).toBe(false);
    expect(loadTestAllowed({ SEED_LOAD_TEST: "true", APP_ENV: "production" })).toBe(false);
    expect(demoAllowed({ SEED_DEMO: "false" })).toBe(false);
  });
});
