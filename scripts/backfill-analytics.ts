/**
 * One-time Phase 4 backfill: `npx tsx scripts/backfill-analytics.ts`.
 * Uses DATABASE_URL from .env. Safe to run again.
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* real environment */
}

async function main() {
  const { db } = await import("../src/server/db");
  const { backfillAnalytics } = await import("../src/server/analytics/backfill");
  const result = await backfillAnalytics(db as never);
  console.log(`✔ ${result.answersUpdated} answers got their survey, ${result.selectionsCreated} option selections created`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
export {};
