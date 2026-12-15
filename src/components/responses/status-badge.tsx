import { Badge } from "@/components/ui/badge";
import { useTranslations } from "next-intl";
import type { QualityStatus, ResponseStatus } from "./types";

const STATUS_COLOR = { COMPLETED: "success", IN_PROGRESS: "info", ABANDONED: "gray", SCREENED_OUT: "warning" } as const;
const QUALITY_COLOR = { OK: "gray", FLAGGED: "warning", APPROVED: "success", REJECTED: "error" } as const;

export function ResponseStatusBadge({ status }: { status: ResponseStatus }) {
  const t = useTranslations("responses.statuses");
  return (
    <Badge size="sm" color={STATUS_COLOR[status]}>
      {t(status)}
    </Badge>
  );
}

export function QualityBadge({ status }: { status: QualityStatus }) {
  const t = useTranslations("responses.quality");
  return (
    <Badge size="sm" color={QUALITY_COLOR[status]}>
      {t(status)}
    </Badge>
  );
}

/** "4 min 05 s" style duration. */
export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m}m ${String(s).padStart(2, "0")}s` : `${s}s`;
}
