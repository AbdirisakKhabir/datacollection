import { PrismaClient } from "@/generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { poolConfigFromUrl } from "./db-config";

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaMariaDb(poolConfigFromUrl(url)) });
}

const globalForPrisma = globalThis as unknown as {
  /** One client per generated PrismaClient class (page and API bundles share it). */
  prismaClients?: Map<typeof PrismaClient, PrismaClient>;
};

// In development the client is kept across hot reloads. After `prisma
// generate` a new PrismaClient class appears; older clients are closed so
// their connection pools don't pile up.
function devClient(): PrismaClient {
  const clients = (globalForPrisma.prismaClients ??= new Map());
  const existing = clients.get(PrismaClient);
  if (existing) return existing;
  const client = createClient();
  clients.set(PrismaClient, client);
  // Keep at most the two newest generations (page + route bundles may lag).
  while (clients.size > 2) {
    const [oldClass, old] = clients.entries().next().value!;
    clients.delete(oldClass);
    void old.$disconnect().catch(() => undefined);
  }
  return client;
}

export const db = process.env.NODE_ENV === "production" ? createClient() : devClient();

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["$transaction"]>[0]>[0];
