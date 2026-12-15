/** Resolves the test database URL and refuses to run against the main one. */
export function testDatabaseUrl(): string {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* CI: real environment */
  }
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL must be set to run the tests.");
  const main = process.env.MAIN_DATABASE_URL ?? process.env.DATABASE_URL;
  if (main && new URL(url).pathname === new URL(main).pathname) {
    throw new Error("TEST_DATABASE_URL must point at a different database than DATABASE_URL.");
  }
  return url;
}
