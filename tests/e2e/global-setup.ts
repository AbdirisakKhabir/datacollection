import { execSync } from "node:child_process";
import { testDatabaseUrl } from "../setup/test-db-url";

/** Migrates and seeds the test database, then creates one user per role. */
export default function globalSetup() {
  const url = testDatabaseUrl();
  const env = {
    ...process.env,
    MAIN_DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_URL: url,
    SUPER_ADMIN_NAME: "Test Super Admin",
    SUPER_ADMIN_EMAIL: "root@test.local",
    SUPER_ADMIN_PASSWORD: "Silver-Meadow-Root-29",
    SEED_DEMO: "false",
  };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
  execSync("npx tsx tests/e2e/seed-e2e.ts", { env, stdio: "inherit" });
}
