/** Settings for the Vitest database: defaults. */
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../src/generated/prisma/client";
import { poolConfigFromUrl } from "../../src/server/db-config";

async function main() {
  const db = new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(process.env.DATABASE_URL!)) });
  await db.setting.deleteMany({});
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
