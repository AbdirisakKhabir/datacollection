import { Badge } from "@/components/ui/badge";
import { useTranslations } from "next-intl";

const COLORS: Record<string, "primary" | "info" | "warning" | "success" | "gray"> = {
  auth: "info",
  users: "primary",
  roles: "warning",
  surveys: "success",
  distributions: "info",
  responses: "primary",
  data_quality: "warning",
  reports: "info",
  field_assignments: "success",
  settings: "warning",
  regions: "info",
  privacy: "primary",
};

export default function ModuleBadge({ module }: { module: string }) {
  const t = useTranslations("activityLog.modules");
  return (
    <Badge size="sm" color={COLORS[module] ?? "gray"}>
      {t.has(module) ? t(module) : module}
    </Badge>
  );
}
