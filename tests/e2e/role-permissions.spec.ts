import { expect, test } from "@playwright/test";
import { confirmStepUp, loginAndWait, ROLE_USERS, sidebar } from "./fixtures";

test("changing a role's permissions changes the other user's menu after a refresh", async ({ browser }) => {
  const viewer = await browser.newPage();
  await loginAndWait(viewer, ROLE_USERS.Viewer);
  await expect(sidebar(viewer).getByRole("link", { name: "Users", exact: true })).toHaveCount(0);

  const admin = await browser.newPage();
  await loginAndWait(admin, ROLE_USERS["Super Admin"]);
  await admin.goto("/admin/roles");
  await admin.getByRole("link", { name: "Viewer", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Viewer", level: 1 })).toBeVisible();

  await admin.getByRole("checkbox", { name: "Users: View" }).click();
  await expect(admin.getByText("You have unsaved changes")).toBeVisible();
  await admin.getByRole("button", { name: "Save changes" }).click();
  await confirmStepUp(admin);
  await expect(admin.getByText(/Permissions for Viewer updated\. [\d,]+ users? affected\./)).toBeVisible();

  await viewer.reload();
  await expect(sidebar(viewer).getByRole("link", { name: "Users", exact: true })).toBeVisible();

  // Put it back for other tests.
  await admin.getByRole("checkbox", { name: "Users: View" }).click();
  await admin.getByRole("button", { name: "Save changes" }).click();
  await confirmStepUp(admin);
  await expect(admin.getByText("You have unsaved changes")).toHaveCount(0);
});

test("ticking Edit also ticks View, and the Super Admin matrix is locked", async ({ page }) => {
  await loginAndWait(page, ROLE_USERS["Super Admin"]);
  await page.goto("/admin/roles");
  await page.getByRole("link", { name: "Field Agent", exact: true }).click();

  const view = page.getByRole("checkbox", { name: "Regions: View" });
  await expect(view).not.toBeChecked();
  await page.getByRole("checkbox", { name: "Regions: Edit" }).click();
  await expect(view).toBeChecked();
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(view).not.toBeChecked();

  await page.goto("/admin/roles");
  // The lock icon is part of the accessible name ("Locked Super Admin").
  await page.getByRole("link", { name: /Super Admin$/ }).first().click();
  await expect(page.getByText("Super Admin always has full access and can't be changed.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Users: Delete" })).toBeDisabled();
});
