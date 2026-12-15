import type { NextRequest } from "next/server";
import { logger } from "../logger";
import { limiters } from "../rate-limit";
import { clientAddress } from "../request-context";

/**
 * Browser protection (Phase 7 §7). One function builds every policy so the
 * proxy, the tests and the docs agree. Dashboard: nonce + strict-dynamic.
 * Field app: nonce, nothing from other sites. Public survey page: its
 * embedding sites from Settings, and Turnstile only when it's used.
 */

export const TURNSTILE = "https://challenges.cloudflare.com";
export const OSM_TILES = "https://*.tile.openstreetmap.org";
export type CspArea = "dashboard" | "field" | "public";

export interface CspOptions {
  nonce: string;
  isDev?: boolean;
  /** Sentry / GlitchTip origin for browser error reports. */
  errorTracker?: string | null;
  /** Public page: sites allowed to embed it. */
  embedOrigins?: string[];
  /** Public page: the bot check is set up (TURNSTILE_SITE_KEY). */
  turnstile?: boolean;
  reportUri?: string;
}

export function buildCsp(area: CspArea, o: CspOptions): string {
  const dev = o.isDev ?? process.env.NODE_ENV !== "production";
  const tracker = o.errorTracker ? ` ${o.errorTracker}` : "";
  const devConnect = dev ? " ws: wss:" : "";
  const scripts = `script-src 'self' 'nonce-${o.nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`;
  const common = ["base-uri 'self'", "form-action 'self'", "object-src 'none'", "font-src 'self' data:", "worker-src 'self'", "manifest-src 'self'"];
  const tail = [...(dev ? [] : ["upgrade-insecure-requests"]), ...(o.reportUri ? [`report-uri ${o.reportUri}`] : [])];
  if (area === "public") {
    const ts = o.turnstile ? ` ${TURNSTILE}` : "";
    return [
      "default-src 'self'",
      `${scripts}${ts}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      `connect-src 'self'${ts}${tracker}${devConnect}`,
      o.turnstile ? `frame-src ${TURNSTILE}` : "frame-src 'none'",
      `frame-ancestors ${o.embedOrigins?.length ? `'self' ${o.embedOrigins.join(" ")}` : "'none'"}`,
      ...common,
      ...tail,
    ].join("; ");
  }
  if (area === "field") {
    // The field app loads nothing from other sites (not even map tiles). Its page is a
    // static, precached offline app shell, so a per-request nonce can't match the cached
    // HTML: own scripts only, inline allowed, never eval.
    return ["default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", `connect-src 'self'${devConnect}`, "frame-src 'none'", "frame-ancestors 'none'", ...common, ...tail].join("; ");
  }
  return [
    "default-src 'self'",
    scripts,
    // Charts and the Base UI positioning set inline styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${OSM_TILES}`,
    `connect-src 'self'${tracker}${devConnect}`,
    "frame-src 'none'",
    "frame-ancestors 'none'",
    ...common,
    ...tail,
  ].join("; ");
}

/** Permissions-Policy: geolocation only in the field app; the rest off everywhere. */
export function permissionsPolicy(area: CspArea) {
  const geo = area === "field" ? "geolocation=(self)" : "geolocation=()";
  return [geo, "camera=()", "microphone=()", "payment=()", "usb=()", "serial=()", "bluetooth=()", "hid=()", "midi=()", "magnetometer=()", "gyroscope=()", "accelerometer=()", "display-capture=()", "browsing-topics=()", "interest-cohort=()"].join(", ");
}

/** Every security header for a page response (CSP set separately). */
export function securityHeaders(area: CspArea, isDev = process.env.NODE_ENV !== "production"): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": permissionsPolicy(area),
    // The public page may be embedded (frame-ancestors from Settings); the rest never.
    "Cross-Origin-Opener-Policy": area === "public" ? "same-origin-allow-popups" : "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    ...(area === "public" ? {} : { "X-Frame-Options": "DENY" }),
    ...(isDev ? {} : { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }),
  };
}

export function newNonce() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** POST /api/security/csp-report: rate limited, small, logged without query strings. */
export async function recordCspReport(req: NextRequest) {
  const ip = clientAddress(req.headers) ?? "unknown";
  const { success } = await limiters.publicApi.limit(`csp:${ip}`);
  if (!success) return;
  const text = (await req.text()).slice(0, 10 * 1024);
  try {
    const body = JSON.parse(text) as { "csp-report"?: Record<string, unknown> } | { body?: Record<string, unknown> }[];
    const reports = Array.isArray(body) ? body.map((b) => b.body ?? {}) : [body["csp-report"] ?? {}];
    for (const r of reports.slice(0, 10)) {
      const strip = (v: unknown) => (typeof v === "string" ? v.split("?")[0].slice(0, 200) : undefined);
      logger.warn(
        {
          csp: {
            directive: strip(r["violated-directive"] ?? r.effectiveDirective ?? r["effective-directive"]),
            blocked: strip(r["blocked-uri"] ?? r.blockedURL),
            page: strip(r["document-uri"] ?? r.documentURL),
            source: strip(r["source-file"] ?? r.sourceFile),
          },
        },
        "CSP violation",
      );
    }
  } catch {
    /* not JSON: ignore */
  }
}
