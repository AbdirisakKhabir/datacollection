import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSerwist } from "@serwist/turbopack";

const withNextIntl = createNextIntlPlugin();

const isDev = process.env.NODE_ENV !== "production";

// Page CSP (with a nonce per request), Permissions-Policy and the other page
// headers are set by src/proxy.ts (src/server/security/csp.ts, Phase 7 §7).
// These apply to everything else: API responses and static files.
const commonHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // E2E tests build into a separate folder so they don't disturb `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The Docker image (deploy/Dockerfile) builds a standalone server; `next start` keeps working locally.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // PDF reports load playwright-core at runtime; the trace misses its data files (browsers.json).
  outputFileTracingIncludes: { "/**": ["./node_modules/playwright-core/**/*", "./docs/guides/**/*", "./docs/manual/**/*"] },
  /* config options here */
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
  images: {
    localPatterns: [
      {
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.svg": {
        loaders: ["@svgr/webpack"],
        as: "*.js",
      },
    },
  },
  poweredByHeader: false,
  redirects() {
    return [
      // The template's old auth routes.
      { source: "/signin", destination: "/login", permanent: true },
      { source: "/signup", destination: "/login", permanent: true },
      // The spec's /dashboard is the home page here.
      { source: "/dashboard", destination: "/", permanent: true },
      // Authenticator-app login was removed (SMS codes come later); old links land on sessions.
      { source: "/account/security", destination: "/account/sessions", permanent: false },
      // Surveys have one language now; translations were removed.
      { source: "/surveys/:id/translations", destination: "/surveys/:id/builder", permanent: true },
    ];
  },
  headers() {
    return Promise.resolve([
      { source: "/:path*", headers: commonHeaders },
      {
        // JSON and files from the API are never rendered as pages, framed or used by other sites.
        source: "/api/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; sandbox" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
    ]);
  },
};

export default withSerwist(withNextIntl(nextConfig));
