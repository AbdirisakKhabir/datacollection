import { expect, test } from "@playwright/test";
import { loginAndWait, ROLE_USERS, sidebar } from "./fixtures";

const ADMIN_LINKS = ["Users", "Roles & Permissions", "Activity Log"];

const expected: Record<keyof typeof ROLE_USERS, { links: string[]; canAddUser: boolean; canNewRole: boolean }> = {
  "Super Admin": { links: ADMIN_LINKS, canAddUser: true, canNewRole: true },
  Admin: { links: ADMIN_LINKS, canAddUser: true, canNewRole: false },
  "Survey Manager": { links: [], canAddUser: false, canNewRole: false },
  "Field Agent": { links: [], canAddUser: false, canNewRole: false },
  Viewer: { links: [], canAddUser: false, canNewRole: false },
};

for (const [role, email] of Object.entries(ROLE_USERS) as [keyof typeof ROLE_USERS, string][]) {
  test(`${role} sees only the menus and buttons the role allows`, async ({ page }) => {
    await loginAndWait(page, email);
    const nav = sidebar(page);
    await expect(nav.getByRole("link", { name: "Dashboard" })).toBeVisible();

    for (const name of ADMIN_LINKS) {
      const link = nav.getByRole("link", { name, exact: true });
      if (expected[role].links.includes(name)) await expect(link).toBeVisible();
      else await expect(link).toHaveCount(0);
    }

    await page.goto("/admin/users");
    if (expected[role].links.includes("Users")) {
      await expect(page.getByRole("heading", { name: "Users", level: 2 })).toBeVisible();
      await expect(page.getByRole("link", { name: "Add user" })).toHaveCount(expected[role].canAddUser ? 1 : 0);
    } else {
      await expect(page.getByText("You don't have access to this page")).toBeVisible();
    }

    if (expected[role].links.includes("Roles & Permissions")) {
      await page.goto("/admin/roles");
      await expect(page.getByRole("button", { name: "New role" })).toHaveCount(expected[role].canNewRole ? 1 : 0);
    }
  });
}
