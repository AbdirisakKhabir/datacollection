import { getRequestConfig } from "next-intl/server";
import { getSetting } from "@/server/settings";

import { type Locale, routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = routing.locales.includes(requested as Locale)
    ? (requested as Locale)
    : routing.defaultLocale;

  return {
    locale,
    // Timestamps are stored in UTC and shown in Settings › General › time zone.
    timeZone: await getSetting("org.timeZone").catch(() => "Africa/Mogadishu"),
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
