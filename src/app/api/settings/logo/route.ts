import { randomBytes } from "node:crypto";
import { requirePermission } from "@/server/authorize";
import { LOGO_MAX_BYTES, logoUrl } from "@/server/branding";
import { checkLogo } from "@/server/security/uploads";
import { ValidationError } from "@/server/errors";
import { json, route } from "@/server/http";
import { msg } from "@/server/messages";
import { getSetting, updateSettings } from "@/server/settings";
import { storage } from "@/server/storage";

/** Upload the organisation logo (PNG or SVG, max 500 KB). */
export const POST = route(async (req) => {
  const user = await requirePermission("settings.update");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ValidationError({ file: [msg("validation.required")] });
  if (file.size > LOGO_MAX_BYTES) throw new ValidationError({ file: [msg("api.logoTooLarge")] });
  // Phase 7 §6.3: the type comes from the bytes; SVG is cleaned (no scripts, handlers or outside links).
  const { data, type, ext } = await checkLogo(Buffer.from(await file.arrayBuffer()), file.type);

  const old = await getSetting("org.logo");
  const key = `branding/logo-${randomBytes(6).toString("hex")}.${ext}`;
  await storage().put(key, data, type);
  await updateSettings(user, "general", { "org.logo": key });
  if (old) await storage().delete(old).catch(() => undefined);
  return json({ data: { url: await logoUrl() } });
});

/** Back to the built-in Telesom logo. */
export const DELETE = route(async () => {
  const user = await requirePermission("settings.update");
  const old = await getSetting("org.logo");
  await updateSettings(user, "general", {}, ["org.logo"]);
  if (old) await storage().delete(old).catch(() => undefined);
  return json({ data: { url: await logoUrl() } });
});
