import { Badge } from "@/components/ui/badge";
import { useTranslations } from "next-intl";
import type { UserStatus } from "./types";

const COLORS = { ACTIVE: "success", INACTIVE: "gray", LOCKED: "error" } as const;

export default function StatusBadge({ status }: { status: UserStatus }) {
  const t = useTranslations("users.status");
  return (
    <Badge size="sm" color={COLORS[status]}>
      {t(status)}
    </Badge>
  );
}
