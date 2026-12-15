"use client";

import { Textarea } from "@/components/ui/textarea";
import { useTranslations } from "next-intl";
import FormattingToolbar from "../formatting-toolbar";

interface TextCardProps {
  id: string;
  label: string;
  value: string;
  fallback: string;
  placeholder: string;
  readOnly: boolean;
  onChange: (value: string) => void;
}

/** Editable message card on the canvas (the thank-you message). */
export default function TextCard({ id, label, value, fallback, placeholder, readOnly, onChange }: TextCardProps) {
  const t = useTranslations("surveys.builder");
  return (
    <section className="rounded-xl border border-gray-200 bg-white px-6 py-5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
          {label}
          {!value && fallback && <span className="ms-2 rounded bg-amber-50 px-1.5 text-xs text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">{t("missing")}</span>}
        </span>
        {!readOnly && <FormattingToolbar targetId={id} value={value} onChange={onChange} disabled={readOnly} />}
      </div>
      <Textarea
        id={id}
        variant="underline"
        rows={1}
        value={value}
        readOnly={readOnly}
        placeholder={fallback || placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-9 resize-none py-1.5 field-sizing-content"
      />
    </section>
  );
}
