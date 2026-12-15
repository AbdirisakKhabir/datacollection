import { expect, test } from "@playwright/test";
import { loginAndWait, ROLE_USERS } from "./fixtures";

/** Data analysis and insights: the page opens from the Reports menu and analyses a survey. */
test("analysis and insights for a survey", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS["Survey Manager"]);
  await page.getByRole("button", { name: "Reports" }).click();
  await page.getByRole("link", { name: "Analysis and insights" }).click();
  await expect(page.getByRole("heading", { name: "Data analysis and insights", level: 2 })).toBeVisible();
  await expect(page.getByText("Choose a survey to see its analysis.")).toBeVisible();
  await page.getByRole("combobox", { name: "Survey" }).click();
  // A survey with answered responses (made by the reports spec; "E2E results …").
  await page.getByRole("option", { name: /E2E results/ }).first().click();
  await expect(page.getByText(/What people answered/).first()).toBeVisible({ timeout: 30_000 });
  // Pies next to bars; no executive summary and no group comparison.
  await expect(page.locator(".recharts-pie").first()).toBeVisible();
  await expect(page.getByText("Executive summary")).toHaveCount(0);
  await expect(page.getByText(/Who: how groups differ/)).toHaveCount(0);
  // Every section draws charts.
  await expect(page.locator(".recharts-surface").first()).toBeVisible();
  expect(await page.locator(".recharts-surface").count()).toBeGreaterThan(1);
});
