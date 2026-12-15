import NextAuth from "next-auth";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { authConfig } from "./server/auth.config";
import { buildCsp, newNonce, securityHeaders, type CspArea } from "./server/security/csp";
import { getSetting } from "./server/settings";

const intl = createMiddleware(routing);
const { auth } = NextAuth(authConfig);

const PUBLIC_PATHS = ["/login"];
const LOCALE_PREFIX = new RegExp(`^/(${routing.locales.join("|")})(/|$)`);

// Browser error reports go to the Sentry / GlitchTip host when it's set up.
const errorTracker = (() => {
  try {
    return process.env.NEXT_PUBLIC_SENTRY_DSN ? new URL(process.env.NEXT_PUBLIC_SENTRY_DSN).origin : null;
  } catch {
    return null;
  }
})();

/**
 * Phase 7 §7: a fresh nonce per page request, given to Next.js through the
 * request's CSP header (it adds the nonce to its own scripts) and sent to
 * the browser with the other security headers. Settings › Security+ can
 * switch the CSP to report-only (staging, first week).
 */
async function withCsp(req: NextRequest, area: CspArea, make: (headers: Headers) => NextResponse | Promise<NextResponse>) {
  const nonce = newNonce();
  const reportOnly = await getSetting("security.cspReportOnly").catch(() => false);
  const embedOrigins = area === "public" ? await getSetting("public.embedOrigins").catch(() => [] as string[]) : [];
  const csp = buildCsp(area, { nonce, errorTracker, embedOrigins, turnstile: Boolean(process.env.TURNSTILE_SITE_KEY), reportUri: "/api/security/csp-report" });
  const header = reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(header, csp);
  const res = await make(requestHeaders);
  res.headers.set(header, csp);
  for (const [k, v] of Object.entries(securityHeaders(area))) res.headers.set(k, v);
  return res;
}

const next = (headers: Headers) => NextResponse.next({ request: { headers } });

/**
 * Redirects signed-out visitors to /login, then runs next-intl.
 * This only checks that a session cookie exists; permissions and the
 * full session checks happen on the server in pages and Route Handlers.
 */
export default auth(async (req) => {
  const { pathname, search } = req.nextUrl;

  // The public survey page: no session, no locale.
  if (pathname.startsWith("/s/")) return withCsp(req, "public", next);
  // The field app (its own login with device tokens) and the PDF print pages (one-time token).
  if (pathname === "/collect" || pathname.startsWith("/collect/")) return withCsp(req, "field", next);
  if (pathname.startsWith("/print/")) return withCsp(req, "dashboard", next);
  // Already rewritten to a locale (/en/…, /so/…): in the standalone server the
  // locale rewrite can come back through here as a new request. Let it reach
  // the page; every page and API route checks the session itself.
  if (LOCALE_PREFIX.test(pathname)) return withCsp(req, "dashboard", next);

  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const signedIn = Boolean(req.auth?.userId);

  if (!signedIn && !isPublic) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  return withCsp(req, "dashboard", (headers) => {
    // next-intl reads the request headers we pass on (with the nonce and CSP).
    const forwarded = new Request(req.url, { headers, method: req.method });
    return intl(new (req.constructor as typeof NextRequest)(forwarded));
  });
});

export const config = {
  // Pages only: API routes check sessions themselves; static files need no CSP.
  // The service worker (/serwist/) is served as is.
  matcher: [
    {
      source: "/((?!api/|serwist/|_next/|_vercel|.*\\..*).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    "/s/:path*",
  ],
};
