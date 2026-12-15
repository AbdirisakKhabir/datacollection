import { z } from "zod";

/**
 * Validation messages are keys into the `validation` namespace of
 * src/messages/en.json. The client translates them with next-intl and the
 * server turns them into English text for API responses.
 */
export const V = {
  required: "required",
  nameLength: "nameLength",
  email: "email",
  phone: "phone",
  passwordLength: "passwordLength",
  passwordStrength: "passwordStrength",
  passwordTooLong: "passwordTooLong",
  passwordSameAsEmail: "passwordSameAsEmail",
  passwordsDontMatch: "passwordsDontMatch",
  regionsRequired: "regionsRequired",
  roleNameLength: "roleNameLength",
  descriptionLength: "descriptionLength",
  invalidDate: "invalidDate",
} as const;

export const PHONE_REGEX = /^\+2526\d{8}$/;

/**
 * Phase 7 §3.2 (NIST): no composition rules. The server checks the real
 * rules (length by role, strength, common passwords, own name, history).
 */
export const passwordRule = z.string().min(8, V.passwordLength).max(128, V.passwordTooLong);

const toInt = (fallback: number, max?: number) =>
  z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? undefined : Number(v)),
    z
      .number()
      .int()
      .min(1)
      .catch(fallback)
      .default(fallback)
      .transform((n) => (max ? Math.min(n, max) : n)),
  );

export const paginationSchema = z.object({
  page: toInt(1),
  perPage: toInt(25, 100),
});

export const directionSchema = z.enum(["asc", "desc"]).catch("asc");

export interface Paginated<T> {
  data: T[];
  meta: { page: number; perPage: number; total: number; lastPage: number };
}
