/**
 * Phase 7 §5.1 key rotation.
 *   1. Put the new key first: ENCRYPTION_KEYS="k2:<new>,k1:<old>" and restart the app.
 *   2. npx tsx scripts/rotate-keys.ts           # re-encrypts everything on k1 with k2 (resumable)
 *   3. When it reports 0 left, remove k1 from ENCRYPTION_KEYS and restart.
 *   npx tsx scripts/rotate-keys.ts --status          # only count what is still on an old key
 *   npx tsx scripts/rotate-keys.ts --blind-index     # after changing BLIND_INDEX_KEY: rebuild phone hashes
 * Generate a key: openssl rand -base64 32
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* real environment */
}

async function main() {
  const { db } = await import("../src/server/db");
  const rotation = await import("../src/server/security/rotation");
  const { keyRing } = await import("../src/server/security/crypto/keys");
  const current = keyRing().current;
  if (process.argv.includes("--blind-index")) {
    const r = await rotation.rebuildBlindIndex(db);
    console.log(`✔ Phone hashes rebuilt: ${r.users} users, ${r.responses} responses.`);
  } else if (!process.argv.includes("--status")) {
    console.log(`Re-encrypting with ${current}…`);
    const r = await rotation.rotateKeys(db, { onProgress: (what, n) => process.stdout.write(`\r  ${what}: ${n}   `) });
    process.stdout.write("\n");
    console.log(`✔ Re-encrypted: ${Object.entries(r).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    const { logActivity } = await import("../src/server/services/activity-log");
    const { msg } = await import("../src/server/messages");
    const total = Object.values(r).reduce((a, b) => a + b, 0);
    await logActivity({ action: "key_rotated", module: "security", subject: null, description: msg("activity.security.key_rotated", { key: current, count: total.toLocaleString("en") }) }, { actor: { id: null, name: "System" }, meta: { ip: null, userAgent: null } });
  }
  const left = await rotation.valuesOnOldKeys(db);
  const n = Object.values(left).reduce((a, b) => a + b, 0);
  console.log(n ? `• Still on an old key: ${JSON.stringify(left)}` : `✔ Everything is on ${current}. Old keys can be removed from ENCRYPTION_KEYS.`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export {};
