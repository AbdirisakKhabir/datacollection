import { headers } from "next/headers";

export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/**
 * The client's address. Nginx sets X-Real-IP (and overwrites
 * X-Forwarded-For) from the connection, so clients can't fake it; the
 * forwarded header is only a fallback for setups without Nginx.
 */
export function clientAddress(h: Headers): string | null {
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

export function metaFromHeaders(h: Headers): RequestMeta {
  const ip = clientAddress(h);
  return {
    ip: ip ? ip.slice(0, 45) : null,
    userAgent: h.get("user-agent")?.slice(0, 255) ?? null,
  };
}

/** IP and user agent of the current request (empty outside a request). */
export async function getRequestMeta(): Promise<RequestMeta> {
  try {
    return metaFromHeaders(await headers());
  } catch {
    return { ip: null, userAgent: null };
  }
}
