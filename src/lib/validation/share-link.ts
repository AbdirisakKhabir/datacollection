import { z } from "zod";

export const SHARE_SOURCES = ["DEFAULT", "WHATSAPP", "FACEBOOK", "INSTAGRAM", "TIKTOK", "WEBSITE", "APP", "QR_POSTER", "EMAIL", "BRANCH", "OTHER"] as const;
export type ShareSourceValue = (typeof SHARE_SOURCES)[number];

const emptyToNull = (v: unknown) => (v === "" ? null : v);

export const createShareLinkSchema = z.object({
  name: z.string().trim().min(2, "linkNameLength").max(120, "linkNameLength"),
  source: z.enum(SHARE_SOURCES).exclude(["DEFAULT"]),
  presetRegionId: z.preprocess(emptyToNull, z.string().max(40).nullable().optional()),
  expiresAt: z.preprocess(emptyToNull, z.coerce.date().nullable().optional()),
});

export const updateShareLinkSchema = createShareLinkSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type CreateShareLinkData = z.output<typeof createShareLinkSchema>;
export type UpdateShareLinkData = z.output<typeof updateShareLinkSchema>;

export const qrQuerySchema = z.object({
  format: z.enum(["png", "svg"]).catch("png"),
  size: z.coerce.number().int().min(128).max(2048).catch(512),
  download: z.enum(["1"]).optional().catch(undefined),
});
