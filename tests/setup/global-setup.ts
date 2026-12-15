import { execSync } from "node:child_process";
import { testDatabaseUrl } from "./test-db-url";

/**
 * Brings the test database up to date and seeds it. Non-destructive:
 * `migrate deploy` only applies pending migrations and the seed upserts.
 * Tests create uniquely named records, so they don't need an empty database.
 */
export default function setup() {
  const url = testDatabaseUrl();
  const env = {
    ...process.env,
    MAIN_DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL: url,
    SUPER_ADMIN_NAME: "Test Super Admin",
    SUPER_ADMIN_EMAIL: "root@test.local",
    SUPER_ADMIN_PASSWORD: "Silver-Meadow-Root-29",
    SEED_DEMO: "false",
    PRISMA_HIDE_UPDATE_MESSAGE: "1",
  };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
  // Phase 7: rows from before the activity log chain get their hashes (no-op once it started).
  execSync("npx tsx scripts/verify-log-chain.ts --seal --no-verify", { env, stdio: "pipe" });
  // Settings back to defaults on the test database.
  execSync("npx tsx tests/setup/test-settings.ts", { env, stdio: "pipe" });
}
