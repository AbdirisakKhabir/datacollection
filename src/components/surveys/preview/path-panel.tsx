"use client";

import { useTranslations } from "next-intl";
import type { PathStep } from "./types";

/** Each question reached and why ("Rule 1 matched on Q3 → Q7"). */
export default function PathPanel({ path, numberOf, ended }: { path: PathStep[]; numberOf: (key: string) => string; ended: boolean }) {
  const t = useTranslations("surveys.preview");
  if (path.length === 0) return <p className="text-sm text-gray-500 dark:text-gray-400">{t("pathEmpty")}</p>;
  const line = (s: PathStep) => {
    const r = s.reason;
    switch (r.kind) {
      case "start":
        return s.to ? t("start", { q: numberOf(s.to) }) : t("ended");
      case "rule":
        return r.action === "END"
          ? t("ruleEnd", { rule: r.ruleIndex + 1, from: numberOf(r.from) })
          : t("ruleMatched", { rule: r.ruleIndex + 1, from: numberOf(r.from), to: s.to ? numberOf(s.to) : "—" });
      case "default":
        return t("defaultNext", { from: numberOf(r.from), to: s.to ? numberOf(s.to) : "—" });
      case "last":
        return t("lastQuestion", { from: numberOf(r.from) });
    }
  };
  return (
    <ol className="space-y-2 text-sm">
      {path.map((s, i) => (
        <li key={i} className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/3">
          <span className="text-gray-800 dark:text-white/90">{line(s)}</span>
          {s.notShown.length > 0 && (
            <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">
              {t("notShown", { list: s.notShown.map(numberOf).join(", ") })}
            </span>
          )}
        </li>
      ))}
      {ended && <li className="px-3 text-xs font-medium text-gray-500">{t("ended")}</li>}
    </ol>
  );
}
