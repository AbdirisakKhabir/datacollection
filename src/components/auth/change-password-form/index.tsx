"use client";

import PasswordInput from "@/components/common/password-input";
import PasswordStrength from "@/components/common/password-strength";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Link, useRouter } from "@/i18n/navigation";
import { api, applyFieldErrors } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { changePasswordSchema, type ChangePasswordInput } from "@/lib/validation/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn, signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";

interface ChangePasswordFormProps {
  email: string;
  forced: boolean;
}

export default function ChangePasswordForm({ email, forced }: ChangePasswordFormProps) {
  const t = useTranslations("auth.changePassword");
  const tc = useTranslations("common");
  const fieldError = useFieldError();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const newPassword = useWatch({ control, name: "newPassword" });

  const onSubmit = async (data: ChangePasswordInput) => {
    setError(null);
    try {
      await api("/api/me/change-password", { method: "POST", body: data });
    } catch (e) {
      if (!applyFieldErrors(e, setFieldError)) {
        setError(e instanceof Error ? e.message : tc("genericError"));
      }
      return;
    }
    // Changing the password ends every session, including this one,
    // so sign in again with the new password.
    await signIn("credentials", { email, password: data.newPassword, redirect: false });
    router.replace("/");
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {forced && (
        <Alert variant="warning">
          <AlertDescription>{t("forced")}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Helps password managers pair the new password with the account. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />

      <Field data-invalid={Boolean(errors.currentPassword)}>
        <FieldLabel htmlFor="currentPassword">{t("current")}</FieldLabel>
        <PasswordInput
          id="currentPassword"
          autoComplete="current-password"
          aria-invalid={errors.currentPassword ? true : undefined}
          {...register("currentPassword")}
        />
        <FieldError errors={fieldError(errors.currentPassword)} />
      </Field>

      <Field data-invalid={Boolean(errors.newPassword)}>
        <FieldLabel htmlFor="newPassword">{t("new")}</FieldLabel>
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          aria-invalid={errors.newPassword ? true : undefined}
          {...register("newPassword")}
        />
        <PasswordStrength password={newPassword} />
        <FieldDescription>{t("rules")}</FieldDescription>
        <FieldError errors={fieldError(errors.newPassword)} />
      </Field>

      <Field data-invalid={Boolean(errors.confirmPassword)}>
        <FieldLabel htmlFor="confirmPassword">{t("confirm")}</FieldLabel>
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          aria-invalid={errors.confirmPassword ? true : undefined}
          {...register("confirmPassword")}
        />
        <FieldError errors={fieldError(errors.confirmPassword)} />
      </Field>

      <Button className="w-full" size="lg" type="submit" disabled={isSubmitting}>
        {isSubmitting ? t("submitting") : t("submit")}
      </Button>

      <div className="text-center text-sm">
        {forced ? (
          <button
            type="button"
            className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
            onClick={async () => {
              await fetch("/api/me/logout", { method: "POST" }).catch(() => undefined);
              await signOut({ redirectTo: "/login" });
            }}
          >
            {t("logOut")}
          </button>
        ) : (
          <Link href="/" className="text-brand-500 hover:text-brand-600 dark:text-brand-400">
            {t("backToDashboard")}
          </Link>
        )}
      </div>
    </form>
  );
}
