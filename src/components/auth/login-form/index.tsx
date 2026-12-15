"use client";

import PasswordInput from "@/components/common/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useFieldError } from "@/lib/use-field-error";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

const KNOWN_ERRORS = [
  "invalid",
  "locked",
  "inactive",
  "rate_limited",
] as const;

/** Only allow same-site relative paths as the post-login target. */
function safeCallback(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

export default function LoginForm() {
  const t = useTranslations("auth.login");
  const fieldError = useFieldError();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (data: LoginInput) => {
    setError(null);
    const result = await signIn("credentials", {
      ...data,
      redirect: false,
    });
    if (!result || result.error) {
      const code = KNOWN_ERRORS.find((c) => c === result?.code) ?? "generic";
      setError(t(`errors.${code}`));
      return;
    }
    // Navigate and re-render on the server with the new session cookie.
    router.replace(safeCallback(searchParams.get("callbackUrl")));
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-5">
        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            placeholder={t("emailPlaceholder")}
            aria-invalid={errors.email ? true : undefined}
            {...register("email")}
          />
          <FieldError errors={fieldError(errors.email)} />
        </Field>

        <Field data-invalid={Boolean(errors.password)}>
          <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder={t("passwordPlaceholder")}
            aria-invalid={errors.password ? true : undefined}
            {...register("password")}
          />
          <FieldError errors={fieldError(errors.password)} />
        </Field>
      </div>

      <Button
        className="w-full"
        size="lg"
        type="submit"
        disabled={isSubmitting}
      >
        {isSubmitting ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
