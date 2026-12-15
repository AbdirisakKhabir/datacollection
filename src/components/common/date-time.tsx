"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useFormatter, useNow, useTimeZone, useTranslations, type DateTimeFormatOptions } from "next-intl";
import { formatDateFixed } from "@/shared/score-limits";

const FULL: DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

/** "2 hours ago" with the full date (Somaliland time) on hover. */
export function RelativeTime({ value }: { value: string | Date | null | undefined }) {
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const t = useTranslations("common");
  if (!value) return <span className="text-gray-400 dark:text-gray-500">{t("never")}</span>;
  const date = new Date(value);
  return (
    <Tooltip>
      <TooltipTrigger render={<time dateTime={date.toISOString()} />} className="cursor-default">
        {format.relativeTime(date, now)}
      </TooltipTrigger>
      <TooltipContent>{format.dateTime(date, FULL)}</TooltipContent>
    </Tooltip>
  );
}

/** Full date and time in Somaliland time. */
export function DateTime({
  value,
  options = FULL,
}: {
  value: string | Date | null | undefined;
  options?: DateTimeFormatOptions;
}) {
  const format = useFormatter();
  const timeZone = useTimeZone();
  const t = useTranslations("common");
  if (!value) return <span className="text-gray-400 dark:text-gray-500">{t("never")}</span>;
  const date = new Date(value);
  // Settings › General › date format (the default keeps the language's own style).
  const fixed = options === FULL ? formatDateFixed(date, timeZone ?? "Africa/Mogadishu") : null;
  return <time dateTime={date.toISOString()}>{fixed ?? format.dateTime(date, options)}</time>;
}
