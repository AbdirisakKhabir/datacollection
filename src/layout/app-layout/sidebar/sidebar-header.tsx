"use client";

import { SidebarHeader } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";
import Image from "next/image";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  return (
    <SidebarHeader className="border-b border-gray-200 bg-white px-5 pt-5 pb-5">
      <Link
        href="/"
        className="flex items-center justify-center"
      >
        {showContent ? (
          <Image
            src="/api/branding/logo"
            alt="Telesom"
            width={390}
            height={215}
            priority
            unoptimized
            className="h-20 w-auto"
          />
        ) : (
          <Image
            src="/images/logo/telesom-icon.png"
            alt="Telesom"
            width={597}
            height={329}
            priority
            unoptimized
            className="h-10 w-auto"
          />
        )}
      </Link>
    </SidebarHeader>
  );
}
