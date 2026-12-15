import { createSerwistRoute } from "@serwist/turbopack";
import { FIELD_APP_VERSION } from "@/field/version";

/** Serves /serwist/sw.js, built from src/app/sw.ts (Serwist for Turbopack). */
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
  // Only the field app shell is precached; its JS is cached as it loads.
  globPatterns: [],
  additionalPrecacheEntries: [
    { url: "/collect", revision: `${FIELD_APP_VERSION}-${process.env.NEXT_BUILD_ID ?? "dev"}` },
    { url: "/icons/field-192.png", revision: FIELD_APP_VERSION },
    { url: "/images/logo/telesom-logo.png", revision: FIELD_APP_VERSION },
  ],
});
