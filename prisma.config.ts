import { defineConfig } from "prisma/config";

// Node 20.12+ can read .env files without the dotenv package.
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file (CI or production): rely on the real environment.
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    // scripts/deploy-migrate.sh points this at a copy without the later migrations
    // (Phase 7: phones are encrypted between two migrations).
    path: process.env.PRISMA_MIGRATIONS_PATH || "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
