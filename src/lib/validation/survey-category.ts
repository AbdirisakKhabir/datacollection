import { z } from "zod";

const description = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().trim().max(255, "descriptionLength").nullable().optional(),
);

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, "categoryNameLength").max(60, "categoryNameLength"),
  description,
});

export const updateCategorySchema = createCategorySchema.extend({
  isActive: z.boolean().optional(),
});

export type CreateCategoryData = z.output<typeof createCategorySchema>;
export type UpdateCategoryData = z.output<typeof updateCategorySchema>;
