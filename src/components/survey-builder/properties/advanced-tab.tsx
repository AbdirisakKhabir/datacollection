"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { KEY_REGEX } from "@/lib/validation/survey";
import { isGsm7, renderQuestion, toGsmFriendly, type QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { renameKey, setOption, setQuestionText, updateQuestion } from "../ops";
import { useBuilder } from "../store";

/** Question key, icons, option export values and the SMS length. */
export default function AdvancedTab({ q }: { q: QuestionDef }) {
  const t = useTranslations("surveys.props");
  const s = useBuilder();
  const { language, readOnly } = s;
  const [keyDraft, setKeyDraft] = useState<string | null>(null);

  const def = { versionId: "", defaultLanguage: s.defaultLanguage, languages: s.languages, texts: s.texts, questions: s.questions };
  const sms = renderQuestion(def, q.key, language, "SMS");
  const hasCurly = !isGsm7(sms.text) && isGsm7(toGsmFriendly(sms.text));

  const commitKey = () => {
    if (keyDraft === null) return;
    const next = keyDraft.trim();
    setKeyDraft(null);
    if (!KEY_REGEX.test(next) || s.questions.some((x) => x.key === next && x.key !== q.key)) return;
    s.edit((c) => renameKey(c, q.key, next));
    s.setAutoKeys(s.autoKeys.filter((k) => k !== q.key));
    s.select(next, "advanced");
  };

  return (
    <div className="space-y-5">
      <Field>
        <FieldLabel htmlFor="q-key">{t("key")}</FieldLabel>
        <Input
          id="q-key"
          value={keyDraft ?? q.key}
          readOnly={readOnly}
          className="h-9 font-mono text-xs"
          onChange={(e) => setKeyDraft(e.target.value)}
          onBlur={commitKey}
          onKeyDown={(e) => e.key === "Enter" && commitKey()}
          aria-invalid={keyDraft !== null && !KEY_REGEX.test(keyDraft) ? true : undefined}
        />
        <FieldDescription>{t("keyHint")}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="q-icon">{t("icon")}</FieldLabel>
        <Input
          id="q-icon"
          value={q.icon ?? ""}
          readOnly={readOnly}
          placeholder={t("iconPlaceholder")}
          className="h-9"
          onChange={(e) => s.edit((c) => updateQuestion(c, q.key, { icon: e.target.value || null }), `icon:${q.key}`)}
        />
      </Field>

      {q.options.length > 0 && (
        <table className="w-full text-xs">
          <thead className="text-gray-500 dark:text-gray-400">
            <tr>
              <th className="pb-1 text-start font-medium">{t("optionKey")}</th>
              <th className="pb-1 text-start font-medium">{t("optionValue")}</th>
              <th className="pb-1 text-start font-medium">{t("icon")}</th>
            </tr>
          </thead>
          <tbody>
            {q.options.map((o) => (
              <tr key={o.key}>
                <td className="py-1 pe-2 font-mono text-gray-600 dark:text-gray-400">{o.key}</td>
                <td className="py-1 pe-2">
                  <Input value={o.value} readOnly={readOnly} className="h-8 text-xs" aria-label={t("optionValue")} onChange={(e) => s.edit((c) => setOption(c, q.key, o.key, { value: e.target.value.slice(0, 60) || o.key }), `val:${q.key}:${o.key}`)} />
                </td>
                <td className="py-1">
                  <Input value={o.icon ?? ""} readOnly={readOnly} className="h-8 text-xs" aria-label={t("icon")} onChange={(e) => s.edit((c) => setOption(c, q.key, o.key, { icon: e.target.value || null }), `oicon:${q.key}:${o.key}`)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600 dark:bg-white/3 dark:text-gray-400">
        {t("sms", { length: sms.length, parts: sms.smsParts ?? 1 })}
        {hasCurly && !readOnly && (
          <Button
            variant="link"
            className="ms-2 text-xs"
            onClick={() =>
              s.edit((c) => {
                let next = setQuestionText(c, q.key, language, "text", toGsmFriendly(q.texts[language]?.text ?? ""));
                for (const o of q.options) {
                  next = setOption(next, q.key, o.key, { labels: { ...o.labels, [language]: toGsmFriendly(o.labels[language] ?? "") } });
                }
                return next;
              })
            }
          >
            {t("fixQuotes")}
          </Button>
        )}
      </div>
    </div>
  );
}
