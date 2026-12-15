import { z } from "zod";
import { V, passwordRule } from "./common";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email(V.email)),
  password: z.string().min(1, V.required),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, V.required),
    newPassword: passwordRule,
    confirmPassword: z.string().min(1, V.required),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: V.passwordsDontMatch,
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
