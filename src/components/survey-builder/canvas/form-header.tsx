"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import FormattingToolbar from "../formatting-toolbar";

interface FormHeaderProps {
  title: string;
  canEditTitle: boolean;
  onTitleChange: (value: string) => void;
  onTitleCommit: () => void;
  intro: string;
  introFallback: string;
  readOnly: boolean;
  fontClass: string;
  onIntroChange: (value: string) => void;
}

/** Top card: survey title and the intro message (the form description). */
export default function FormHeader({ title, canEditTitle, onTitleChange, onTitleCommit, intro, introFallback, readOnly, fontClass, onIntroChange }: FormHeaderProps) {
  const t = useTranslations("surveys.builder");
  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      <div className="h-2.5 bg-telesom-blue dark:bg-telesom-blue-light" />
      <div className="space-y-4 px-6 pt-5 pb-6">
        <Input
          variant="underline"
          value={title}
          readOnly={!canEditTitle}
          aria-label={t("titleLabel")}
          placeholder={t("titlePlaceholder")}
          onChange={(e) => onTitleChange(e.target.value)}
          onBlur={onTitleCommit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={cn("h-auto py-1 text-heading-six font-semibold text-gray-900 sm:text-3xl dark:text-white", fontClass)}
        />
        <div>
          <Textarea
            id="survey-intro"
            variant="underline"
            rows={1}
            value={intro}
            readOnly={readOnly}
            aria-label={t("intro")}
            placeholder={introFallback || t("introPlaceholder")}
            onChange={(e) => onIntroChange(e.target.value)}
            className="min-h-9 resize-none py-1.5 field-sizing-content"
          />
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-xs text-gray-400 dark:text-gray-500">
              {t("intro")}
              {!intro && introFallback && <span className="ms-2 rounded bg-amber-50 px-1.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">{t("missing")}</span>}
            </span>
            {!readOnly && <FormattingToolbar targetId="survey-intro" value={intro} onChange={onIntroChange} disabled={readOnly} />}
          </div>
        </div>
      </div>
    </section>
  );
}
