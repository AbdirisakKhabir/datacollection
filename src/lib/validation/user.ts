import { z } from "zod";
import { PHONE_REGEX, V, directionSchema, paginationSchema, passwordRule } from "./common";

export const USER_STATUSES = ["ACTIVE", "INACTIVE", "LOCKED"] as const;
export const LANGUAGES = ["EN", "SO"] as const;
export const REGION_SCOPES = ["ALL", "SELECTED"] as const;

const optionalPhone = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().trim().regex(PHONE_REGEX, V.phone).nullable().optional(),
);

const baseUserFields = {
  name: z.string().trim().min(2, V.nameLength).max(120, V.nameLength),
  email: z.string().trim().toLowerCase().max(190, V.email).pipe(z.email(V.email)),
  phone: optionalPhone,
  roleId: z.string().min(1, V.required),
  status: z.enum(["ACTIVE", "INACTIVE"]),
  language: z.enum(LANGUAGES),
  regionScope: z.enum(REGION_SCOPES),
  regionIds: z.array(z.string().min(1)).default([]),
};

function regionsCheck(
  data: { regionScope: string; regionIds: string[] },
  ctx: z.RefinementCtx,
) {
  if (data.regionScope === "SELECTED" && data.regionIds.length === 0) {
    ctx.addIssue({ code: "custom", path: ["regionIds"], message: V.regionsRequired });
  }
}

export const createUserSchema = z
  .object({
    ...baseUserFields,
    generatePassword: z.boolean().default(true),
    password: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    regionsCheck(data, ctx);
    if (!data.generatePassword) {
      const result = passwordRule.safeParse(data.password ?? "");
      if (!result.success) {
        ctx.addIssue({
          code: "custom",
          path: ["password"],
          message: result.error.issues[0]?.message ?? V.passwordStrength,
        });
      } else if (data.password!.toLowerCase() === data.email.toLowerCase()) {
        ctx.addIssue({ code: "custom", path: ["password"], message: V.passwordSameAsEmail });
      }
    }
  });

export const updateUserSchema = z
  .object(baseUserFields)
  .superRefine(regionsCheck);

export const userStatusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export const userListQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(120).optional().catch(undefined),
  roleId: z.string().optional().catch(undefined),
  status: z.enum(USER_STATUSES).optional().catch(undefined),
  regionId: z.string().optional().catch(undefined),
  sort: z.enum(["name", "createdAt", "lastLoginAt"]).catch("createdAt").default("createdAt"),
  direction: directionSchema.default("desc"),
});

export type CreateUserInput = z.input<typeof createUserSchema>;
export type CreateUserData = z.output<typeof createUserSchema>;
export type UpdateUserInput = z.input<typeof updateUserSchema>;
export type UpdateUserData = z.output<typeof updateUserSchema>;
export type UserListQuery = z.output<typeof userListQuerySchema>;
