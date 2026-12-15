import { z } from "zod";
import { V } from "./common";

const description = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().trim().max(255, V.descriptionLength).nullable().optional(),
);

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, V.roleNameLength).max(60, V.roleNameLength),
  description,
  copyFromRoleId: z.preprocess(
    (v) => (v === "" ? null : v),
    z.string().nullable().optional(),
  ),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2, V.roleNameLength).max(60, V.roleNameLength),
  description,
});

export const rolePermissionsSchema = z.object({
  permissions: z.array(z.string()),
});

export type CreateRoleInput = z.input<typeof createRoleSchema>;
export type UpdateRoleInput = z.input<typeof updateRoleSchema>;
export type CreateRoleData = z.output<typeof createRoleSchema>;
export type UpdateRoleData = z.output<typeof updateRoleSchema>;
