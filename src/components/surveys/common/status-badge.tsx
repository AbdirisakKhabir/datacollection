import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import type { SurveyStatus } from "./types";

const STYLES: Record<SurveyStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300",
  SCHEDULED: "bg-status-scheduled text-white dark:bg-status-scheduled dark:text-white",
  LIVE: "bg-status-live text-white dark:bg-status-live dark:text-white",
  PAUSED: "bg-status-paused text-gray-900 dark:bg-status-paused dark:text-gray-900",
  CLOSED: "bg-gray-700 text-white dark:bg-gray-600 dark:text-white",
  ARCHIVED: "bg-gray-200 text-gray-500 dark:bg-white/5 dark:text-gray-400",
};

export default function SurveyStatusBadge({ status, className }: { status: SurveyStatus; className?: string }) {
  const t = useTranslations("surveys.status");
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap",
        STYLES[status],
        className,
      )}
    >
      {t(status)}
    </span>
  );
}
