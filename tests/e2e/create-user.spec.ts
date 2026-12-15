import { expect, test } from "@playwright/test";
import { confirmStepUp, login, loginAndWait, ROLE_USERS } from "./fixtures";

test("create a user with a generated password, then they must change it at first login", async ({ page, browser }) => {
  const stamp = Date.now().toString(36);
  const email = `new.${stamp}@test.local`;

  await loginAndWait(page, ROLE_USERS.Admin);
  await page.goto("/admin/users/new");
  await page.getByLabel("Full name").fill(`Hodan Test ${stamp}`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("combobox", { name: /Role/ }).click();
  await page.getByRole("option", { name: "Viewer" }).click();
  await page.getByRole("button", { name: "Create user" }).click();
  await confirmStepUp(page);

  const dialog = page.getByRole("dialog", { name: "Temporary password" });
  await expect(dialog).toBeVisible();
  const password = (await dialog.locator("code").textContent())!.trim();
  expect(password).toHaveLength(14);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(/\/admin\/users\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: `Hodan Test ${stamp}`, level: 1 })).toBeVisible();

  // The new user signs in on their own device (a fresh browser context).
  const context = await browser.newContext();
  const newUser = await context.newPage();
  await login(newUser, email, password);
  await expect(newUser).toHaveURL(/\/change-password$/);
  await expect(newUser.getByText("You must change your temporary password")).toBeVisible();

  // Any other page sends them back to /change-password.
  await newUser.goto("/admin/users");
  await expect(newUser).toHaveURL(/\/change-password$/);

  await newUser.getByLabel("Current password").fill(password);
  await newUser.getByLabel("New password", { exact: true }).fill("Brand New Copper Lamp 7");
  await newUser.getByLabel("Confirm new password").fill("Brand New Copper Lamp 7");
  await newUser.getByRole("button", { name: "Change password" }).click();
  await expect(newUser).toHaveURL(/\/$/);
  await expect(newUser.getByRole("button", { name: new RegExp(`Hodan Test ${stamp}`) })).toBeVisible();
  await context.close();
});
