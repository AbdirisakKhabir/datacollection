import { expect, test } from "@playwright/test";
import { confirmStepUp, E2E_PASSWORD, loginAndWait, ROLE_USERS } from "./fixtures";

/** Phase 7: sessions, step-up before exports, read-only mode (spec §16.3). */

test("see and end another session from My sessions", async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Firefox/130.0" });
  const a = await first.newPage();
  const b = await second.newPage();
  await loginAndWait(a, ROLE_USERS.Viewer);
  await loginAndWait(b, ROLE_USERS.Viewer);

  await a.goto("/account/sessions");
  await expect(a.getByRole("heading", { name: "My sessions" })).toBeVisible();
  await expect(a.getByText("This device")).toBeVisible();
  const other = a.locator("tr", { hasText: "Firefox" }).first();
  await expect(other).toBeVisible();
  await other.getByRole("button", { name: "Sign out" }).click();
  await expect(a.getByText("Session ended.")).toBeVisible();

  // The other browser is signed out at its next request.
  await b.goto("/admin/users");
  await expect(b).toHaveURL(/\/login/);
  await first.close();
  await second.close();
});

test("exporting asks for the password first, then the file downloads", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS.Admin);
  await page.goto("/admin/activity-log");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const dialog = page.getByRole("dialog", { name: "Confirm it's you" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Password").fill("wrong-password");
  await dialog.getByRole("button", { name: "Confirm" }).click();
  await expect(dialog.getByText(/password/i).last()).toBeVisible();
  await dialog.getByLabel("Password").fill(E2E_PASSWORD);
  await dialog.getByRole("button", { name: "Confirm" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^activity-log-.*\.csv$/);
});

test("read-only mode: another admin can't save; switching it off restores normal use", async ({ page, browser }) => {
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  await page.goto("/admin/security/emergency");
  const row = page.locator("li", { hasText: "Read-only mode" }).first();
  await row.getByRole("button", { name: "Turn on" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("e2e drill");
  await page.getByRole("dialog").getByRole("button", { name: "Turn on" }).click();
  await confirmStepUp(page);
  await expect(row.getByText("On", { exact: true })).toBeVisible();

  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await loginAndWait(admin, ROLE_USERS.Admin);
  await expect(admin.getByText("Read-only mode").first()).toBeVisible(); // the banner
  await admin.goto("/surveys/categories");
  const res = await admin.request.post("/api/survey-categories", { data: { name: `RO test ${Date.now()}`, description: "" } });
  expect(res.status()).toBe(423);

  await row.getByRole("button", { name: "Turn off" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("drill over");
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await confirmStepUp(page);
  await expect(row.getByText("Off", { exact: true })).toBeVisible();
  const ok = await admin.request.post("/api/survey-categories", { data: { name: `RO test ${Date.now()}`, description: "" } });
  expect(ok.status()).toBe(201);
  await ctx.close();
});

test("Security Center overview and alerts open for a Super Admin", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  await page.goto("/admin/security");
  await expect(page.getByRole("heading", { name: "Security", level: 2 })).toBeVisible();
  await expect(page.getByText("Security checklist")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Security Center" });
  await tabs.getByRole("link", { name: "Alerts" }).click();
  await expect(page.getByText("Suspicious activity found by the automatic checks.")).toBeVisible();
  await tabs.getByRole("link", { name: "Access" }).click();
  await expect(page.getByText("Who can do what")).toBeVisible();
});
