import { expect, type Page } from "@playwright/test";

export const E2E_PASSWORD = "Amber-Falcon-River-83";

/** One active user per seeded role, created by seed-e2e.ts. */
export const ROLE_USERS = {
  "Super Admin": "e2e.superadmin@test.local",
  Admin: "e2e.admin@test.local",
  "Survey Manager": "e2e.manager@test.local",
  "Field Agent": "e2e.agent@test.local",
  Viewer: "e2e.viewer@test.local",
} as const;

/** Extra users for the Phase 6 specs (so other specs' users stay untouched). */
export const EXTRA_USERS = {
  /** Viewer who sets up two-step login. */
  security: { email: "e2e.security@test.local", role: "Viewer", language: "EN" },
  /** Admin who uses the dashboard in Somali. */
  somali: { email: "e2e.somali@test.local", role: "Admin", language: "SO" },
} as const;

export async function login(page: Page, email: string, password = E2E_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function loginAndWait(page: Page, email: string, password = E2E_PASSWORD) {
  await login(page, email, password);
  await expect(page).toHaveURL(/\/$/);
}

export function sidebar(page: Page) {
  return page.locator('[data-slot="sidebar"]').first();
}

/**
 * Phase 7 §3.4: risky actions open "Confirm it's you". Fills in the password
 * when the dialog shows up (it doesn't if the password was confirmed in the
 * last few minutes).
 */
export async function confirmStepUp(page: Page, password = E2E_PASSWORD) {
  const dialog = page.getByRole("dialog", { name: "Confirm it's you" });
  try {
    await dialog.waitFor({ state: "visible", timeout: 4000 });
  } catch {
    return false;
  }
  await dialog.getByLabel("Password").fill(password);
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog).toBeHidden();
  return true;
}
