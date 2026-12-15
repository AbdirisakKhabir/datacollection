import AuthCard from "@/components/auth/auth-card";
import ChangePasswordForm from "@/components/auth/change-password-form";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/server/authorize";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("changePassword") };
}

export default async function ChangePasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const user = await getCurrentUser();
  if (!user) return redirect({ href: "/login", locale });

  const t = await getTranslations("auth.changePassword");
  return (
    <AuthCard title={t("title")} subtitle={t("subtitle")}>
      <ChangePasswordForm email={user.email} forced={user.mustChangePassword} />
    </AuthCard>
  );
}
