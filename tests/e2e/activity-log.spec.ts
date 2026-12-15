import { expect, test } from "@playwright/test";
import { confirmStepUp, loginAndWait, ROLE_USERS } from "./fixtures";

test("filter and export the activity log", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS.Admin);
  await page.goto("/admin/activity-log");
  await expect(page.getByRole("heading", { name: "Activity Log", level: 2 })).toBeVisible();

  await page.getByRole("combobox", { name: "Module" }).click();
  await page.getByRole("option", { name: "Auth" }).click();
  await expect(page).toHaveURL(/module=auth/);
  // Wait until the filtered rows have replaced the previous page.
  await expect
    .poll(async () => {
      const modules = await page.locator("tbody tr td:nth-child(3)").allTextContents();
      return modules.length > 0 && modules.every((m) => m.trim() === "Auth");
    })
    .toBe(true);

  // Open the side panel for a row.
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog", { name: "Activity details" })).toBeVisible();
  await page.keyboard.press("Escape");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  // Phase 7: exports ask for the password first.
  expect(await confirmStepUp(page)).toBe(true);
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^activity-log-\d{4}-\d{2}-\d{2}\.csv$/);
});
