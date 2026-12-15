import NotificationsPage from "@/components/notifications/notifications-page";
import { pageUser } from "@/server/page-guard";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("notifications") };
}

/** Every signed-in user has their own notifications. */
export default async function NotificationsRoute({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await pageUser();
  return <NotificationsPage />;
}
