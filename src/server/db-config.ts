import { readFileSync } from "node:fs";
import type { PoolConfig } from "mariadb";

/**
 * Turns a Prisma-style MySQL URL into a mariadb pool config.
 * Supports `?socket=/path/to/mysql.sock` (used by MAMP) as well as host/port.
 *
 * TLS (Phase 7 §5.4): `?sslaccept=strict` verifies the server certificate
 * (CA from `sslcert=/path/ca.pem` or DB_SSL_CA); `?sslaccept=accept_invalid_certs`
 * or `?ssl=true` encrypts without checking it (only for testing).
 */
export function poolConfigFromUrl(url: string): PoolConfig {
  const u = new URL(url);
  const socket = u.searchParams.get("socket");
  const accept = u.searchParams.get("sslaccept");
  const caFile = u.searchParams.get("sslcert") || process.env.DB_SSL_CA;
  const ssl =
    accept === "strict"
      ? { rejectUnauthorized: true, ...(caFile ? { ca: readFileSync(caFile, "utf8") } : {}) }
      : accept === "accept_invalid_certs" || u.searchParams.get("ssl") === "true"
        ? { rejectUnauthorized: false }
        : undefined;
  return {
    host: socket ? undefined : u.hostname || "localhost",
    port: socket ? undefined : Number(u.port || 3306),
    socketPath: socket ?? undefined,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
    connectionLimit: Number(u.searchParams.get("connection_limit") ?? 10),
    // MySQL 8 caching_sha2_password over plain TCP in local dev (not needed with TLS).
    allowPublicKeyRetrieval: !socket && !ssl,
    timezone: "Z",
    ...(ssl ? { ssl } : {}),
  };
}
