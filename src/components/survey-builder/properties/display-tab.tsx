"use client";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { QuestionDef } from "@/server/survey-engine";
import { useTranslations } from "next-intl";
import { setDisplay } from "../ops";
import { useBuilder } from "../store";
import { ConditionGroupEditor, type RegionOption } from "./condition-editor";

/** "Always show" or "Show only if…" (may only look at earlier questions). */
export default function DisplayTab({ q, regions }: { q: QuestionDef; regions: RegionOption[] }) {
  const t = useTranslations("surveys.display");
  const s = useBuilder();
  const qIndex = s.questions.findIndex((x) => x.key === q.key);
  const earlier = s.questions.slice(0, qIndex).map((x) => x.key);
  const group = q.displayConditions;
  const conditional = Boolean(group);

  return (
    <div className="space-y-4">
      <RadioGroup
        value={conditional ? "if" : "always"}
        disabled={s.readOnly}
        onValueChange={(v) =>
          s.edit((c) =>
            setDisplay(
              c,
              q.key,
              v === "always"
                ? null
                : {
                    match: "ALL",
                    conditions: [
                      earlier.length
                        ? { source: "answer", questionKey: earlier[earlier.length - 1], operator: "answered" }
                        : { source: "respondent", field: "customer_type", operator: "is", value: "postpaid" },
                    ],
                  },
            ),
          )
        }
        className="space-y-2"
      >
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <RadioGroupItem value="always" />
          {t("always")}
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <RadioGroupItem value="if" />
          {t("onlyIf")}
        </label>
      </RadioGroup>
      {group && (
        <ConditionGroupEditor
          group={group}
          currentKey={q.key}
          allowedKeys={earlier}
          regions={regions}
          readOnly={s.readOnly}
          onChange={(g) => s.edit((c) => setDisplay(c, q.key, g.conditions.length ? g : null), `display:${q.key}`)}
        />
      )}
      <p className="text-xs text-gray-500 dark:text-gray-400">{t("hint")}</p>
    </div>
  );
}
