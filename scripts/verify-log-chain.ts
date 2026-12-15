/**
 * Phase 7 §8.3: checks the activity log hash chain.
 *   npx tsx scripts/verify-log-chain.ts          # check (exit code 1 when broken)
 *   npx tsx scripts/verify-log-chain.ts --seal   # deploy step: hash rows written before the chain existed
 * The nightly check also runs from /api/cron/security. --seal needs the
 * migration database user (the app user can't UPDATE activity_logs).
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* real environment */
}

async function main() {
  const { db } = await import("../src/server/db");
  const chain = await import("../src/server/security/log-chain");
  if (process.argv.includes("--seal")) {
    const r = await chain.sealLegacyRows(db);
    console.log(r.alreadyStarted ? "✔ The chain has already started; nothing to seal." : `✔ Sealed ${r.sealed} existing activity log rows.`);
    if (process.argv.includes("--no-verify")) {
      await db.$disconnect();
      return;
    }
  }
  const r = await chain.verifyChain(db);
  if (r.ok) console.log(`✔ Activity log chain verified (${r.checked.toLocaleString("en")} rows). Latest hash ${r.lastHash ?? "—"}`);
  else console.error(`✖ Activity log chain broken at row seq ${r.firstBrokenSeq} (${r.checked.toLocaleString("en")} rows checked before it).`);
  await db.$disconnect();
  process.exit(r.ok ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export {};
