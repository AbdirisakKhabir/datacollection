"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { Link } from "@/i18n/navigation";
import { BellIcon, ChevronDownIcon, InfoCircleIcon, KeyIcon, LogOutIcon, UserCircleIcon, SmartphoneIcon, DocIcon } from "@/icons";
import { useCan, useCurrentUser } from "@/lib/can";
import { cn, getInitials } from "@/utils";
import { signOut } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

export default function UserDropdown() {
  const t = useTranslations("userDropdown");
  const user = useCurrentUser();
  const can = useCan();
  const [isOpen, setIsOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const locale = useLocale();

  /** Saves EN / SO to the profile and reloads in that language. */
  const switchLanguage = async (language: "EN" | "SO") => {
    if (language.toLowerCase() === locale) return;
    await fetch("/api/me/language", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language }) });
    window.location.reload();
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await fetch("/api/me/logout", { method: "POST" }).catch(() => undefined);
    await signOut({ redirectTo: "/login" });
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger className="dropdown-toggle flex items-center gap-3 text-gray-700 dark:text-gray-400">
        <Avatar className="size-11 rounded-lg">
          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} className="rounded-lg" />}
          <AvatarFallback className="rounded-lg bg-brand-50 font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
            {getInitials(user.name)}
          </AvatarFallback>
        </Avatar>
        <span className="hidden max-w-40 truncate text-sm font-medium sm:block">{user.name}</span>
        <ChevronDownIcon
          className={cn(
            "size-5 text-gray-500 duration-200 dark:text-gray-400",
            isOpen ? "rotate-180" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={12} className="w-65 p-3">
        <div className="px-3 py-2">
          <span className="block truncate text-sm font-medium text-gray-700 dark:text-gray-300">
            {user.name}
          </span>
          <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
            {user.email}
          </span>
          <Badge size="sm" className="mt-2">
            {user.role.name}
          </Badge>
        </div>

        <DropdownMenuSeparator />

        <div className="flex items-center justify-between gap-2 px-3 py-2" role="group" aria-label={t("language")}>
          <span className="text-sm text-gray-700 dark:text-gray-300">{t("language")}</span>
          <div className="flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800">
            {(["EN", "SO"] as const).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={locale === l.toLowerCase()}
                onClick={() => switchLanguage(l)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold",
                  locale === l.toLowerCase() ? "bg-white text-gray-900 shadow-theme-xs dark:bg-gray-700 dark:text-white" : "text-gray-500 dark:text-gray-400",
                )}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <DropdownMenuSeparator />

        {can("users.view") && (
          <DropdownMenuItem render={<Link href={`/admin/users/${user.id}`} />}>
            <UserCircleIcon className="size-6" />
            {t("myAccount")}
          </DropdownMenuItem>
        )}

        <DropdownMenuItem render={<Link href="/notifications?tab=preferences" />}>
          <BellIcon className="size-6" />
          {t("notifications")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/account/sessions" />}>
          <SmartphoneIcon className="size-6" />
          {t("sessions")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/docs" />}>
          <DocIcon className="size-6" />
          {t("docs")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/help" />}>
          <InfoCircleIcon className="size-6" />
          {t("help")}
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link href="/change-password" />}>
          <KeyIcon className="size-6" />
          {t("changePassword")}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem variant="destructive" onClick={handleSignOut} disabled={signingOut}>
          <LogOutIcon />
          {signingOut ? t("signingOut") : t("signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
