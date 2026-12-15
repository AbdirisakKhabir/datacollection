"use client";

import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";
import { MenuTwoIcon, XIcon } from "@/icons";
import ThemeToggleButton from "@/layout/header/theme-toggler";
import NotificationBell from "@/components/notifications/bell";
import UserDropdown from "@/layout/header/user-dropdown";
import { useTranslations } from "next-intl";
import Image from "next/image";

export default function AppHeader() {
  const t = useTranslations("header");
  const { openMobile, toggleSidebar } = useSidebar();

  return (
    <header className="sticky top-0 z-50 flex w-full shrink-0 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <div className="flex grow items-center justify-between gap-3 px-3 py-3 sm:gap-4 xl:px-6 xl:py-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            className="text-gray-500 lg:size-11 dark:text-gray-400"
            onClick={toggleSidebar}
            aria-label={t("toggleSidebar")}
          >
            {openMobile ? (
              <XIcon className="size-6" />
            ) : (
              <MenuTwoIcon className="size-auto! rtl:-scale-x-100" />
            )}
          </Button>

          <Link href="/" className="xl:hidden">
            <Image
              width={390}
              height={215}
              unoptimized
              className="h-10 w-auto"
              src="/api/branding/logo"
              alt="Telesom"
            />
          </Link>
        </div>

        <div className="flex items-center gap-2 2xsm:gap-3">
          <ThemeToggleButton />
          <NotificationBell />
          <UserDropdown />
        </div>
      </div>
    </header>
  );
}
