/**
 * Phase 7 §5.2: encrypts the plain phone numbers of users and responses.
 *   npx tsx scripts/encrypt-existing-phones.ts
 * Run after migration 20261124080000_security and before
 * 20261124090000_drop_plain_phones (deploy/scripts run it in that order).
 * Uses DATABASE_URL and the key ring (ENCRYPTION_KEYS, BLIND_INDEX_KEY). Safe to run again.
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* real environment */
}

async function main() {
  const { db } = await import("../src/server/db");
  const { encryptExistingPhones, plainPhonesLeft } = await import("../src/server/security/phone-migration");
  const r = await encryptExistingPhones(db);
  if (!r.plainColumns) console.log("✔ No plain phone columns left (already dropped).");
  else console.log(`✔ Encrypted ${r.users} user and ${r.responses} response phone numbers; ${await plainPhonesLeft(db)} left.`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
export {};
