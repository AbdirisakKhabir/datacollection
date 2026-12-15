import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  // English and Somali (spec Phase 6 §5). The language comes from the user's
  // profile; the NEXT_LOCALE cookie mirrors it (set by the language switch).
  locales: ["en", "so"],
  defaultLocale: "en",
  localePrefix: "never",
  // The NEXT_LOCALE cookie (set from the profile) decides; without it,
  // the browser's language is a first guess that LocaleSync corrects.
  localeDetection: true,
});

export type Locale = (typeof routing.locales)[number];
