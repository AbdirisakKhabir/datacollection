/**
 * Staging only: 50 field agents (loadagent1..50@staging.local) with one
 * assignment each on a live survey, for load-tests/field-sync.js.
 *   LOAD_SURVEY_ID=<live survey without skip logic> LOAD_PASSWORD=<password> npx tsx load-tests/create-agents.ts
 */
import bcrypt from "bcryptjs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { poolConfigFromUrl } from "../src/server/db-config";

async function main() {
  if (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") throw new Error("Never on production.");
  const surveyId = process.env.LOAD_SURVEY_ID;
  const password = process.env.LOAD_PASSWORD;
  if (!surveyId || !password) throw new Error("Set LOAD_SURVEY_ID and LOAD_PASSWORD.");
  const db = new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(process.env.DATABASE_URL!)) });
  const role = await db.role.findUniqueOrThrow({ where: { name: "Field Agent" } });
  const region = await db.region.findFirstOrThrow({ where: { type: "REGION", isActive: true }, orderBy: { sortOrder: "asc" } });
  const admin = await db.user.findFirstOrThrow({ where: { role: { isLocked: true }, deletedAt: null } });
  const passwordHash = await bcrypt.hash(password, 10);
  const today = new Date(new Date().toISOString().slice(0, 10));
  for (let n = 1; n <= 50; n++) {
    const email = `loadagent${n}@staging.local`;
    const user = await db.user.upsert({
      where: { email },
      update: { passwordHash, status: "ACTIVE", mustChangePassword: false, failedLoginAttempts: 0, lockedUntil: null },
      create: { email, name: `Load agent ${n}`, passwordHash, roleId: role.id, mustChangePassword: false },
    });
    await db.fieldDevice.updateMany({ where: { userId: user.id }, data: { status: "SIGNED_OUT" } });
    const exists = await db.fieldAssignment.findFirst({ where: { agentId: user.id, surveyId, status: { in: ["NOT_STARTED", "IN_PROGRESS"] } } });
    if (!exists) {
      await db.fieldAssignment.create({
        data: { surveyId, agentId: user.id, regionId: region.id, areaName: `Load test area ${n}`, target: 1000, startDate: today, endDate: new Date(today.getTime() + 7 * 86_400_000), gpsMode: "OPTIONAL", createdById: admin.id },
      });
    }
  }
  console.log("✔ 50 load-test agents ready");
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
