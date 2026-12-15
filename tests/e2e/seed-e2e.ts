/**
 * Creates (or resets) one active user per role with a known password for
 * the Playwright tests. Runs against TEST_DATABASE_URL only.
 */
import bcrypt from "bcryptjs";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../src/generated/prisma/client";
import { poolConfigFromUrl } from "../../src/server/db-config";
import { DEFAULT_ROLES } from "../../src/server/default-roles";
import { E2E_PASSWORD, EXTRA_USERS, ROLE_USERS } from "./fixtures";

async function main() {
  const db = new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(process.env.DATABASE_URL!)) });
  const passwordHash = await bcrypt.hash(E2E_PASSWORD, 10);
  const permissionIds = new Map((await db.permission.findMany()).map((p) => [p.name, p.id]));

  for (const [roleName, email] of Object.entries(ROLE_USERS)) {
    const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
    // Put the seeded permissions back, in case an earlier run changed them.
    const defaults = DEFAULT_ROLES.find((r) => r.name === roleName)!;
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({
      data: defaults.permissions.map((p) => ({ roleId: role.id, permissionId: permissionIds.get(p)! })),
    });
    const data = {
      name: `E2E ${roleName}`,
      passwordHash,
      roleId: role.id,
      status: "ACTIVE" as const,
      mustChangePassword: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      deletedAt: null,
      regionScope: "ALL" as const,
      language: "EN" as const,
    };
    const u = await db.user.upsert({ where: { email }, update: data, create: { ...data, email } });
    // Each run registers new phones: free the 2 device slots from earlier runs.
    await db.fieldDevice.updateMany({ where: { userId: u.id, status: { in: ["ACTIVE", "SIGN_OUT_PENDING"] } }, data: { status: "SIGNED_OUT" } });
  }
  for (const x of Object.values(EXTRA_USERS)) {
    const role = await db.role.findUniqueOrThrow({ where: { name: x.role } });
    const data = {
      name: `E2E ${x.email.split("@")[0].slice(4)}`,
      passwordHash,
      roleId: role.id,
      status: "ACTIVE" as const,
      mustChangePassword: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      deletedAt: null,
      regionScope: "ALL" as const,
      language: x.language,
    };
    await db.user.upsert({ where: { email: x.email }, update: data, create: { ...data, email: x.email } });
  }
  // Settings back to defaults.
  await db.setting.deleteMany({});
  await db.$disconnect();
  console.log("✔ e2e users ready");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
