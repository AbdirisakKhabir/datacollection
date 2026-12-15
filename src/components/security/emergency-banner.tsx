import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface EmergencyBannerProps {
  switches: string[];
  superAdmin: boolean;
}

/** Shown on every dashboard page while an emergency switch is on (Phase 7 §10.1). */
export default async function EmergencyBanner({ switches, superAdmin }: EmergencyBannerProps) {
  const t = await getTranslations("security.emergency");
  const readOnly = switches.includes("read_only");
  return (
    <Alert variant="destructive" className="mb-4" role="status">
      <AlertTitle>{readOnly ? t("bannerReadOnly") : t("bannerTitle")}</AlertTitle>
      <AlertDescription>
        {readOnly && !superAdmin ? t("bannerReadOnlyBody") : t("bannerBody", { switches: switches.map((s) => t(`switches.${s}.title` as "switches.read_only.title")).join(", ") })}
      </AlertDescription>
    </Alert>
  );
}
