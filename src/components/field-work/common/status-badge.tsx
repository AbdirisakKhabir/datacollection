import { Badge } from "@/components/ui/badge";
import { useTranslations } from "next-intl";
import type { AssignmentStatus } from "./types";

const COLOR = { NOT_STARTED: "gray", IN_PROGRESS: "info", COMPLETED: "success", CANCELLED: "light" } as const;

export default function AssignmentStatusBadge({ status, overdue }: { status: AssignmentStatus; overdue?: boolean }) {
  const t = useTranslations("fieldWork.statuses");
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge size="sm" color={COLOR[status]}>
        {t(status)}
      </Badge>
      {overdue && (
        <Badge size="sm" color="error">
          {t("overdue")}
        </Badge>
      )}
    </span>
  );
}
