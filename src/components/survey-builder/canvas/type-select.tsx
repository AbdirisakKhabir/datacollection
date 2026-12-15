"use client";

import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QUESTION_TYPE_GROUPS, QUESTION_TYPES, type QuestionType } from "@/server/survey-engine";
import { Fragment } from "react";
import { useTranslations } from "next-intl";
import { TYPE_ICONS } from "../type-meta";

interface TypeSelectProps {
  value: QuestionType;
  disabled: boolean;
  onChange: (type: QuestionType) => void;
}

/** "Multiple choice ▾" picker at the top right of the question being edited, grouped like Google Forms. */
export default function TypeSelect({ value, disabled, onChange }: TypeSelectProps) {
  const t = useTranslations("surveys");
  const items = Object.fromEntries(QUESTION_TYPES.map((type) => [type, t(`types.${type}`)]));

  return (
    <Select items={items} value={value} disabled={disabled} onValueChange={(v) => v && onChange(v as QuestionType)}>
      <SelectTrigger aria-label={t("builder.questionType")} className="sm:w-56">
        <SelectValue>
          {(v: QuestionType) => {
            const Icon = TYPE_ICONS[v];
            return (
              <>
                <Icon className="size-4 text-gray-500 dark:text-gray-400" />
                {items[v]}
              </>
            );
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {QUESTION_TYPE_GROUPS.map((group, g) => (
          <Fragment key={g}>
            {g > 0 && <SelectSeparator />}
            <SelectGroup>
              {group.map((type) => {
                const Icon = TYPE_ICONS[type];
                return (
                  <SelectItem key={type} value={type} className="gap-3 py-2.5">
                    <Icon className="size-5 text-gray-500 dark:text-gray-400" />
                    {items[type]}
                  </SelectItem>
                );
              })}
            </SelectGroup>
          </Fragment>
        ))}
      </SelectContent>
    </Select>
  );
}
