import { storage } from "./storage";
import { getSetting } from "./settings";

/** The organisation logo (Settings › General): uploaded file, or the built-in Telesom logo. */
export const DEFAULT_LOGO = "/images/logo/telesom-logo.png";
export const LOGO_TYPES = { "image/png": "png", "image/svg+xml": "svg" } as const;
export const LOGO_MAX_BYTES = 500 * 1024;

export async function logoFile(): Promise<{ data: Buffer; type: string } | null> {
  const key = await getSetting("org.logo");
  if (!key) return null;
  const data = await storage().get(key);
  if (!data) return null;
  return { data, type: key.endsWith(".svg") ? "image/svg+xml" : "image/png" };
}

/** URL for <img>: the logo endpoint with a version so browsers refetch after a change. */
export async function logoUrl(): Promise<string> {
  const key = await getSetting("org.logo");
  return key ? `/api/branding/logo?v=${encodeURIComponent(key.split("/").pop() ?? "1")}` : DEFAULT_LOGO;
}
