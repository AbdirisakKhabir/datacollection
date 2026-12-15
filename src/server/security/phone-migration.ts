import { Prisma } from "@/generated/prisma/client";
import type { db as Db } from "../db";
import { phoneColumns } from "./crypto/field-crypto";

/**
 * Moves plain phone numbers (Phase 1/3 `phone` columns) into the encrypted
 * columns (Phase 7 §5.2). Raw SQL, so it works whether or not the plain
 * columns still exist. Safe to run again: only rows without phoneEnc change.
 */
export async function encryptExistingPhones(db: typeof Db, batch = 500) {
  const result = { users: 0, responses: 0, plainColumns: false };
  for (const table of ["users", "responses"] as const) {
    const cols = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table} AND COLUMN_NAME = 'phone'`;
    if (!Number(cols[0]?.n)) continue;
    result.plainColumns = true;
    const t = Prisma.raw(`\`${table}\``);
    for (;;) {
      const rows = await db.$queryRaw<{ id: string; phone: string }[]>`SELECT id, phone FROM ${t} WHERE phone IS NOT NULL AND phone <> '' AND phoneEnc IS NULL LIMIT ${batch}`;
      if (!rows.length) break;
      for (const r of rows) {
        const c = phoneColumns(r.phone);
        await db.$executeRaw`UPDATE ${t} SET phoneEnc = ${c.phoneEnc}, phoneHash = ${c.phoneHash}, phoneLast4 = ${c.phoneLast4} WHERE id = ${r.id}`;
      }
      result[table] += rows.length;
    }
  }
  return result;
}

/** Rows that still hold a plain number while the encrypted copy is missing (should be 0 before the drop migration). */
export async function plainPhonesLeft(db: typeof Db) {
  let left = 0;
  for (const table of ["users", "responses"] as const) {
    const cols = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ${table} AND COLUMN_NAME = 'phone'`;
    if (!Number(cols[0]?.n)) continue;
    const t = Prisma.raw(`\`${table}\``);
    const r = await db.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM ${t} WHERE phone IS NOT NULL AND phone <> '' AND phoneEnc IS NULL`;
    left += Number(r[0]?.n ?? 0);
  }
  return left;
}
