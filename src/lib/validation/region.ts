import { z } from "zod";

/** Short, unique, capital letters and numbers (e.g. MRJ, TOG). */
export const regionCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,10}$/, "regionCode");
const name = z.string().trim().min(2, "regionNameLength").max(80, "regionNameLength");

export const createRegionSchema = z
  .object({
    name,
    code: regionCode,
    type: z.enum(["REGION", "DISTRICT"]).default("REGION"),
    parentId: z.string().max(40).nullish(),
  })
  .superRefine((d, ctx) => {
    if (d.type === "DISTRICT" && !d.parentId) ctx.addIssue({ code: "custom", path: ["parentId"], message: "regionParentRequired" });
  });

export const updateRegionSchema = z.object({ name: name.optional(), code: regionCode.optional(), isActive: z.boolean().optional() });

export const reorderRegionsSchema = z.object({ ids: z.array(z.string().max(40)).min(1).max(500) });

export const regionListQuerySchema = z.object({
  includeInactive: z.enum(["1", "true"]).optional().catch(undefined),
  type: z.enum(["REGION", "DISTRICT"]).optional().catch(undefined),
});

export type CreateRegionInput = z.output<typeof createRegionSchema>;
