"use client";

import type { InterviewLocal } from "@/field/db";
import { optionLabel, questionText, stripFormatting, splitGridCell, yesNoLabels, type SurveyDefinition } from "@/shared/survey-engine";
import BigButton from "../big-button";
import { useField } from "../context";
import Screen from "../screen";

interface SummaryStepProps {
  def: SurveyDefinition;
  interview: InterviewLocal;
  path: string[];
  onEdit: (key: string) => void;
  onSave: () => void;
}

/** All answers; tap one to change it; then Save interview (spec §4.3). */
export default function SummaryStep({ def, interview, path, onEdit, onSave }: SummaryStepProps) {
  const { t } = useField();
  const lang = interview.language;
  const show = (key: string) => {
    const a = interview.answers[key];
    const q = def.questions.find((x) => x.key === key)!;
    if (!a || a.status !== "ANSWERED") return t("interview.skipped");
    if (q.type === "YES_NO") return a.value === "yes" ? yesNoLabels(def, q, lang).yes : yesNoLabels(def, q, lang).no;
    const label = (list: typeof q.options, k: string) => {
      const o = list.find((x) => x.key === k);
      return o ? stripFormatting(optionLabel(def, o, lang)) : k;
    };
    if (q.type === "FILE_UPLOAD") return t("interview.files", { count: Array.isArray(a.value) ? a.value.length : 0 });
    if (q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID") {
      const cells = (Array.isArray(a.value) ? (a.value as string[]) : []).map(splitGridCell);
      return (q.rows ?? [])
        .map((r) => {
          const cols = cells.filter((c) => c.row === r.key).map((c) => label(q.options, c.column));
          return cols.length ? `${label(q.rows ?? [], r.key)}: ${cols.join(", ")}` : null;
        })
        .filter(Boolean)
        .join("; ");
    }
    const keys = Array.isArray(a.value) ? (a.value as string[]) : typeof a.value === "string" && q.options.length ? [a.value] : null;
    if (keys) return keys.map((k) => stripFormatting(optionLabel(def, q.options.find((o) => o.key === k) ?? q.options[0], lang))).join(", ") + (a.other ? ` — ${a.other}` : "");
    return String(a.value);
  };
  return (
    <Screen title={t("interview.summary")}>
      <p className="text-base text-gray-700">{t("interview.summaryHint")}</p>
      <ol className="divide-y divide-gray-200 rounded-2xl border-2 border-gray-200 bg-white">
        {path.map((key, i) => {
          const q = def.questions.find((x) => x.key === key)!;
          return (
            <li key={key}>
              <button type="button" onClick={() => onEdit(key)} className="w-full px-4 py-3 text-start">
                <p className="text-sm text-gray-600">
                  {i + 1}. {stripFormatting(questionText(def, q, lang).text)}
                </p>
                <p className="text-lg font-semibold text-gray-900">{show(key)}</p>
              </button>
            </li>
          );
        })}
      </ol>
      <BigButton onClick={onSave} className="min-h-14 text-lg">
        {t("interview.save")}
      </BigButton>
    </Screen>
  );
}
