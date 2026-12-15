import DashboardShell from "@/layout/app-layout/dashboard-shell";
import LocaleSync from "@/components/common/locale-sync";
import ScoreLimits from "@/components/common/score-limits";
import { pageUser } from "@/server/page-guard";
import { loadDateFormat, loadScoreLimits } from "@/server/score-limits";
import { setRequestLocale } from "next-intl/server";
import SecurityPrompts from "@/components/security/prompts";
import EmergencyBanner from "@/components/security/emergency-banner";
import { switchesOn } from "@/server/security/emergency";

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  // Redirects to /login or /change-password when needed.
  const user = await pageUser();
  const [limits, dateFormat, emergency] = await Promise.all([loadScoreLimits(), loadDateFormat(), switchesOn()]);

  return (
    <DashboardShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        role: user.role,
        permissions: user.permissions,
        regionScope: user.regionScope,
        regionIds: user.regionIds,
      }}
    >
      <LocaleSync want={user.language.toLowerCase()} have={locale} />
      <ScoreLimits limits={limits} dateFormat={dateFormat} />
      <SecurityPrompts />
      {emergency.size > 0 && <EmergencyBanner switches={[...emergency]} superAdmin={user.role.isLocked} />}
      {children}
    </DashboardShell>
  );
}
