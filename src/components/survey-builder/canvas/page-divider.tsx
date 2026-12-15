"use client";

import { Button } from "@/components/ui/button";
import { XIcon } from "@/icons";
import { useTranslations } from "next-intl";

interface PageDividerProps {
  page: number;
  total: number;
  removable: boolean;
  onRemove: () => void;
}

/** "Page 2 of 3" line between questions on the canvas. */
export default function PageDivider({ page, total, removable, onRemove }: PageDividerProps) {
  const t = useTranslations("surveys.pages");
  return (
    <div className="flex items-center gap-3 pt-2" role="separator" aria-label={t("page", { n: page, total })}>
      <span className="h-px flex-1 bg-status-live/40" />
      <span className="flex items-center gap-1 rounded-full bg-status-live px-3 py-1 text-xs font-semibold text-white">
        {t("page", { n: page, total })}
        {removable && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t("remove")}
            onClick={onRemove}
            className="-me-1.5 size-5 text-white hover:bg-white/20 hover:text-white"
          >
            <XIcon className="size-3" />
          </Button>
        )}
      </span>
      <span className="h-px flex-1 bg-status-live/40" />
    </div>
  );
}
