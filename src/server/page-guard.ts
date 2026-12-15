import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import type { Permission } from "./access";
import { can, getCurrentUser, type CurrentUser } from "./authorize";

/** Signed-in user for a page, or a redirect to /login (or /change-password). */
export async function pageUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  const locale = await getLocale();
  if (!user) return redirect({ href: "/login", locale });
  if (user.mustChangePassword) return redirect({ href: "/change-password", locale });
  return user;
}

/**
 * For dashboard pages: returns the user when they have the permission,
 * otherwise null so the page renders <Forbidden />.
 */
export async function guardPage(permission: Permission): Promise<CurrentUser | null> {
  const user = await pageUser();
  return can(user, permission) ? user : null;
}
