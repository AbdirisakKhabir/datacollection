import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import ScoreLimits from "@/components/common/score-limits";
import { loadDateFormat, loadScoreLimits } from "@/server/score-limits";
import "../globals.css";

const outfit = Outfit({ subsets: ["latin"] });

export const metadata: Metadata = { title: "Telesom report", robots: { index: false, follow: false } };

/** Root layout for print pages (PDF): no dashboard shell, no session. */
export default async function PrintLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const messages = await getMessages({ locale: "en" });
  const [limits, dateFormat] = await Promise.all([loadScoreLimits(), loadDateFormat()]);
  return (
    <html lang="en">
      <body className={`${outfit.className} bg-white text-gray-900`}>
        <NextIntlClientProvider locale="en" messages={messages} timeZone="Africa/Mogadishu">
          <ScoreLimits limits={limits} dateFormat={dateFormat} />
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
