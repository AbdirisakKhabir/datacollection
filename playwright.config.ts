import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run a production build on port 3100 against the TEST
 * database (TEST_DATABASE_URL), so they never touch development data.
 */
try {
  process.loadEnvFile(".env");
} catch {
  /* CI: real environment */
}

// Lets tests see and route the field app's service worker requests (Background Sync).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: BASE_URL,
    // Phase 7 §6.2: state-changing requests with the session cookie must come from this site.
    // Specs that call the API directly (page.request) send the same Origin the browser would.
    extraHTTPHeaders: { Origin: BASE_URL },
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } }],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `${BASE_URL}/login`,
    timeout: 300_000,
    reuseExistingServer: false,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      AUTH_URL: BASE_URL,
      PUBLIC_SURVEY_URL: BASE_URL,
      AUTH_TRUST_HOST: "true",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "e2e-secret",
      // A fixed test key for secret settings and two-step login secrets.
      SETTINGS_ENCRYPTION_KEY: "ZTJlLXRlc3Qta2V5LW5vdC1mb3ItcmVhbC11c2UtMTI=",
      APP_ENV: "test",
      // Many specs sign in as the same users within a minute (2FA steps count as attempts).
      RATE_LIMIT_MULTIPLIER: "10",
    },
  },
});
