import type { NextRequest } from "next/server";

/**
 * Cross-site request protection (Phase 7 §6.2). A state-changing request
 * that carries the session cookie must come from our own pages: its Origin
 * (or, when missing, Referer) must be this app's address. Requests without
 * the session cookie are left to the permission checks (they get 401).
 */

const SESSION_COOKIE = /(^|;\s*)(__Host-|__Secure-)?authjs\.session-token(\.\d+)?=/;

export function hasSessionCookie(req: Pick<NextRequest, "headers">) {
  return SESSION_COOKIE.test(req.headers.get("cookie") ?? "");
}

/** The addresses the app is served from: the request's own host, AUTH_URL and APP_URL. */
export function allowedOrigins(req: Pick<NextRequest, "headers" | "nextUrl">): Set<string> {
  const out = new Set<string>();
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  if (host) out.add(`${proto}://${host}`.toLowerCase());
  for (const v of [process.env.AUTH_URL, process.env.APP_URL, process.env.PUBLIC_SURVEY_URL]) {
    try {
      if (v) out.add(new URL(v).origin.toLowerCase());
    } catch {
      /* not a URL */
    }
  }
  return out;
}

export function checkOrigin(req: Pick<NextRequest, "headers" | "nextUrl">): boolean {
  if (!hasSessionCookie(req)) return true;
  let origin = req.headers.get("origin");
  if (!origin || origin === "null") {
    const referer = req.headers.get("referer");
    if (!referer) return false;
    try {
      origin = new URL(referer).origin;
    } catch {
      return false;
    }
  }
  return allowedOrigins(req).has(origin.toLowerCase());
}
