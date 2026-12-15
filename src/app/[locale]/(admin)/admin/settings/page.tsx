import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

export default async function SettingsIndex() {
  return redirect({ href: "/admin/settings/general", locale: await getLocale() });
}
