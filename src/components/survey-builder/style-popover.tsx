"use client";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TextIcon } from "@/icons";
import { DEFAULT_STYLE, SURVEY_FONTS, TEXT_SIZES } from "@/server/survey-engine";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { FONT_CLASS, FONT_LABELS } from "../surveys/survey-fonts";
import { setStyle } from "./ops";
import { useBuilder } from "./store";

/** Font family and question text size for the web form. */
export default function StylePopover() {
  const t = useTranslations("surveys.style");
  const s = useBuilder();
  const style = s.style ?? DEFAULT_STYLE;

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("button")} title={t("button")} />}>
        <TextIcon className="size-5" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4 p-4">
        <p className="text-sm font-semibold text-gray-800 dark:text-white/90">{t("title")}</p>
        <div role="radiogroup" aria-label={t("font")} className="space-y-1.5">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{t("font")}</p>
          {SURVEY_FONTS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={style.fontFamily === f}
              disabled={s.readOnly}
              onClick={() => s.edit((c) => setStyle(c, { ...style, fontFamily: f }))}
              className={cn(
                "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-start disabled:opacity-60",
                style.fontFamily === f
                  ? "border-brand-400 bg-brand-50 dark:border-brand-500/50 dark:bg-brand-500/10"
                  : "border-gray-200 hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-white/5",
              )}
            >
              <span className={cn("text-sm text-gray-800 dark:text-white/90", FONT_CLASS[f])}>{FONT_LABELS[f]}</span>
              <span className={cn("truncate ps-3 text-xs text-gray-500", FONT_CLASS[f])}>{t("sample")}</span>
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{t("textSize")}</p>
          <div role="radiogroup" aria-label={t("textSize")} className="flex rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900">
            {TEXT_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={style.textSize === size}
                disabled={s.readOnly}
                onClick={() => s.edit((c) => setStyle(c, { ...style, textSize: size }))}
                className={cn(
                  "flex-1 rounded-md py-1.5 text-xs font-medium",
                  style.textSize === size ? "bg-white text-gray-900 shadow-theme-xs dark:bg-white/10 dark:text-white" : "text-gray-500 dark:text-gray-400",
                )}
              >
                {t(`sizes.${size}`)}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("hint")}</p>
      </PopoverContent>
    </Popover>
  );
}
