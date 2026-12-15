import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { cn } from "@/utils";
import "../globals.css";

const outfit = Outfit({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Telesom",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#009639",
};

/**
 * Root layout for the public survey page (/s/...): no dashboard shell, no
 * next-intl, no session. Respondent texts come from public.<lang>.json.
 */
export default function PublicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="so">
      <body className={cn("min-h-dvh bg-status-live/10", outfit.className)}>{children}</body>
    </html>
  );
}
