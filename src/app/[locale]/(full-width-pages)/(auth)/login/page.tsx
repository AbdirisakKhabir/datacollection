import AuthCard from "@/components/auth/auth-card";
import LoginForm from "@/components/auth/login-form";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/server/authorize";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("login") };
}

export default async function LoginPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  // Already signed in with a valid session: go to the dashboard.
  const user = await getCurrentUser();
  if (user) redirect({ href: user.mustChangePassword ? "/change-password" : "/", locale });

  const t = await getTranslations("auth.login");
  return (
    <AuthCard title={t("title")} subtitle={t("subtitle")}>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
