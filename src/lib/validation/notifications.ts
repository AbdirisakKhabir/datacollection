import { z } from "zod";
import { NOTIFICATION_TYPES } from "@/lib/notifications";

export const notificationListSchema = z.object({
  unread: z.enum(["1", "true"]).optional().catch(undefined),
  type: z.enum(NOTIFICATION_TYPES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
  perPage: z.coerce.number().int().min(1).max(100).catch(20),
});

export const markReadSchema = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().max(40)).min(1).max(200) })]);

export const preferencesSchema = z.object({
  preferences: z.array(z.object({ type: z.enum(NOTIFICATION_TYPES), inApp: z.boolean(), email: z.boolean() })).max(NOTIFICATION_TYPES.length),
});
