"use client";

import ComponentCard from "@/components/common/component-card";
import { cn } from "@/utils";
import { PaperClipIcon } from "@/icons";
import { useFormatter, useTranslations } from "next-intl";
import type { ResponseAnswer } from "../types";

/** Every question the respondent saw, skipped or was passed over. */
export default function AnswersCard({ answers, responseId, compact = false }: { answers: ResponseAnswer[]; responseId: string; compact?: boolean }) {
  const t = useTranslations("responses.detail");
  const format = useFormatter();
  const list = (
    <ol className="divide-y divide-gray-100 dark:divide-gray-800">
      {answers.map((a) => (
        <li key={a.key} className="py-3 first:pt-0 last:pb-0">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {a.no}. <span className="font-mono">{a.key}</span>
          </p>
          <p className="mt-0.5 text-sm font-medium text-gray-800 dark:text-white/90">{a.text}</p>
          {a.status === "ANSWERED" && a.files ? (
            <ul className="mt-1 space-y-1 text-sm">
              {a.files.map((f) => (
                <li key={f.id}>
                  <a
                    href={`/api/responses/${responseId}/files/${f.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-brand-500 hover:text-brand-600 dark:text-brand-400"
                  >
                    <PaperClipIcon className="size-4 shrink-0" />
                    <span className="break-all">{f.name}</span>
                    <span className="text-xs text-gray-400">({format.number(f.size / 1024 / 1024, { maximumFractionDigits: 1 })} MB)</span>
                  </a>
                </li>
              ))}
              {a.files.length === 0 && <li className="text-gray-400 italic dark:text-gray-500">{t("filesMissing")}</li>}
            </ul>
          ) : (
          <p
            className={cn(
              "mt-1 text-sm",
              a.status === "ANSWERED" ? "text-gray-700 dark:text-gray-300" : "text-gray-400 italic dark:text-gray-500",
            )}
          >
            {a.status === "ANSWERED" ? String(a.display ?? "") : a.status === "SKIPPED" ? t("skipped") : t("notShown")}
          </p>
          )}
        </li>
      ))}
    </ol>
  );
  if (compact) return list;
  return (
    <ComponentCard title={t("answers")} desc={t("answersDesc", { count: answers.filter((a) => a.status === "ANSWERED").length })}>
      {answers.length ? list : <p className="text-sm text-gray-500 dark:text-gray-400">{t("noAnswers")}</p>}
    </ComponentCard>
  );
}
