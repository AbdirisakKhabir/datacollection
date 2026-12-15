import { vi } from "vitest";
import { testDatabaseUrl } from "./test-db-url";

process.env.MAIN_DATABASE_URL ??= process.env.DATABASE_URL;
process.env.DATABASE_URL = testDatabaseUrl();
process.env.AUTH_SECRET ??= "test-secret";

/** The session the mocked Auth.js `auth()` returns. Set via helpers.actAs(). */
export const session: { current: { userId: string; sessionVersion: number; sessionId: string } | null } = {
  current: null,
};

vi.mock("@/server/auth", () => ({
  auth: vi.fn(async () => session.current),
  handlers: {},
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
