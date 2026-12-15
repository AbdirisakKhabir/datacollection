import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import "../globals.css";

const outfit = Outfit({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Telesom Field",
  manifest: "/collect/manifest.webmanifest",
  icons: { icon: "/icons/field-192.png", apple: "/icons/field-192.png" },
  appleWebApp: { capable: true, title: "Telesom Field", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#009639",
};

/**
 * Root layout of the field app (/collect): its own light layout, no
 * dashboard shell, no session (the device token is used instead).
 */
export default function CollectLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="so">
      <body className={`${outfit.className} bg-gray-50 text-base text-gray-900 antialiased`}>{children}</body>
    </html>
  );
}
