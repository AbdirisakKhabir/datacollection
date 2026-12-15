"use client";

import { Badge } from "@/components/ui/badge";
import type { QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";

export interface CompareResult {
  a: { versionNo: number };
  b: { versionNo: number };
  textsChanged: boolean;
  added: QuestionDef[];
  removed: QuestionDef[];
  changed: { key: string; fields: string[]; before: QuestionDef; after: QuestionDef }[];
  moved: string[];
}

function QuestionBox({ q, language }: { q: QuestionDef; language: string }) {
  const t = useTranslations("surveys");
  return (
    <div className="rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-800">
      <p className="font-medium text-gray-800 dark:text-white/90">{q.texts[language]?.text || q.key}</p>
      <p className="text-xs text-gray-500">{t(`types.${q.type}`)} · <span className="font-mono">{q.key}</span></p>
      {q.options.length > 0 && <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{q.options.map((o) => o.labels[language] || o.key).join(" · ")}</p>}
      {q.rules.length > 0 && <p className="mt-1 text-xs text-violet-600">{q.rules.length} ×  {t("logic.rule", { n: "" }).trim()}</p>}
    </div>
  );
}

/** Questions added, removed and changed, side by side. */
export default function CompareView({ result, language }: { result: CompareResult; language: string }) {
  const t = useTranslations("surveys.versionsPage");
  const empty = !result.added.length && !result.removed.length && !result.changed.length && !result.moved.length;
  if (empty && !result.textsChanged) return <p className="text-sm text-gray-500">{t("noDiff")}</p>;

  return (
    <div className="space-y-6">
      {result.textsChanged && <p className="text-sm text-amber-700 dark:text-amber-400">{t("textsChanged")}</p>}
      {result.added.length > 0 && (
        <section>
          <h4 className="mb-2 text-sm font-semibold text-green-700 dark:text-green-400">{t("added")} ({result.added.length})</h4>
          <div className="grid gap-2 sm:grid-cols-2">{result.added.map((q) => <QuestionBox key={q.key} q={q} language={language} />)}</div>
        </section>
      )}
      {result.removed.length > 0 && (
        <section>
          <h4 className="mb-2 text-sm font-semibold text-red-600 dark:text-red-400">{t("removed")} ({result.removed.length})</h4>
          <div className="grid gap-2 sm:grid-cols-2">{result.removed.map((q) => <QuestionBox key={q.key} q={q} language={language} />)}</div>
        </section>
      )}
      {result.changed.length > 0 && (
        <section>
          <h4 className="mb-2 text-sm font-semibold text-brand-600 dark:text-brand-400">{t("changed")} ({result.changed.length})</h4>
          <div className="space-y-3">
            {result.changed.map((c) => (
              <div key={c.key}>
                <div className="mb-1 flex flex-wrap gap-1">
                  {c.fields.map((f) => <Badge key={f} size="sm" color="primary">{t(`fields.${f}`)}</Badge>)}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <QuestionBox q={c.before} language={language} />
                  <QuestionBox q={c.after} language={language} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {result.moved.length > 0 && (
        <p className="text-sm text-gray-600 dark:text-gray-400">{t("moved")}: <span className="font-mono text-xs">{result.moved.join(", ")}</span></p>
      )}
    </div>
  );
}
