/**
 * Phase 7 §8.3 / §11.3: table rights of the app's MySQL user (dct_app).
 * Run with the migration user after every migration (the migrate container
 * does it): new tables get rights too. activity_logs is append-only for the
 * app: SELECT and INSERT only, so the hash chain can't be changed from the
 * app even if it were compromised.
 *   DATABASE_URL = the migration user;  APP_DB_USER (default dct_app)
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* real environment */
}

async function main() {
  const appUser = process.env.APP_DB_USER || "dct_app";
  if (!/^[A-Za-z0-9_]{1,32}$/.test(appUser)) throw new Error("APP_DB_USER: letters, digits and _ only");
  const { db } = await import("../src/server/db");
  const users = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) n FROM mysql.user WHERE user = ${appUser}`.catch(() => [{ n: BigInt(1) }]);
  if (!Number(users[0].n)) {
    console.log(`• MySQL user ${appUser} doesn't exist (development?): nothing to do.`);
    return db.$disconnect();
  }
  const dbName = (await db.$queryRaw<{ d: string }[]>`SELECT DATABASE() d`)[0].d;
  const tables = await db.$queryRaw<{ t: string }[]>`SELECT TABLE_NAME t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
  // A database-wide grant would include UPDATE on activity_logs: take everything away first.
  await db.$executeRawUnsafe(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${appUser}'@'%'`).catch(() => undefined);
  for (const { t } of tables) {
    const rights = t === "activity_logs" ? "SELECT, INSERT" : "SELECT, INSERT, UPDATE, DELETE";
    await db.$executeRawUnsafe(`GRANT ${rights} ON \`${dbName}\`.\`${t.replace(/`/g, "")}\` TO '${appUser}'@'%'`);
  }
  console.log(`✔ ${appUser}: rights on ${tables.length} tables (activity_logs: SELECT, INSERT only)`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export {};
