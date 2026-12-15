"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";

const MARKS = {
  bold: { open: "**", close: "**", label: "B", className: "font-bold" },
  italic: { open: "*", close: "*", label: "I", className: "italic font-serif" },
  underline: { open: "__", close: "__", label: "U", className: "underline" },
} as const;

type Mark = keyof typeof MARKS;

interface FormattingToolbarProps {
  /** id of the textarea/input to format. */
  targetId: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Bold / Italic / Underline for a text field. Wraps the selection in
 * markers (removes them when the selection is already wrapped).
 */
export default function FormattingToolbar({ targetId, value, onChange, disabled }: FormattingToolbarProps) {
  const t = useTranslations("surveys.format");

  const apply = (mark: Mark) => {
    const el = document.getElementById(targetId) as HTMLTextAreaElement | HTMLInputElement | null;
    const { open, close } = MARKS[mark];
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const selected = value.slice(start, end);
    let next: string;
    let selStart: number;
    let selEnd: number;

    const before = value.slice(Math.max(0, start - open.length), start);
    const after = value.slice(end, end + close.length);
    if (selected && before === open && after === close) {
      // Already formatted around the selection: remove the markers.
      next = value.slice(0, start - open.length) + selected + value.slice(end + close.length);
      selStart = start - open.length;
      selEnd = selStart + selected.length;
    } else if (selected.startsWith(open) && selected.endsWith(close) && selected.length > open.length + close.length) {
      const inner = selected.slice(open.length, selected.length - close.length);
      next = value.slice(0, start) + inner + value.slice(end);
      selStart = start;
      selEnd = start + inner.length;
    } else {
      next = value.slice(0, start) + open + selected + close + value.slice(end);
      selStart = start + open.length;
      selEnd = selStart + selected.length;
    }
    onChange(next);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(selStart, selEnd);
    });
  };

  return (
    <div role="toolbar" aria-label={t("toolbar")} className="flex gap-1">
      {(Object.keys(MARKS) as Mark[]).map((mark) => (
        <Tooltip key={mark}>
          <TooltipTrigger
            render={
              <button
                type="button"
                disabled={disabled}
                aria-label={t(mark)}
                // Keep the text selection while clicking.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => apply(mark)}
                className={cn(
                  "flex size-7 items-center justify-center rounded-md border border-gray-200 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5",
                  MARKS[mark].className,
                )}
              />
            }
          >
            {MARKS[mark].label}
          </TooltipTrigger>
          <TooltipContent>{t(`${mark}Hint`)}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}
