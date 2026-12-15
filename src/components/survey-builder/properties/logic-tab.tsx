"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { GripVerticalIcon, PlusIcon, TrashBinIcon } from "@/icons";
import type { LogicRuleDef, QuestionDef } from "@/server/survey-engine";
import { cn } from "@/utils";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { questionTitle, setRules } from "../ops";
import { useBuilder } from "../store";
import { ANSWER_OPS, ConditionGroupEditor, type RegionOption } from "./condition-editor";

interface RuleCardProps {
  id: string;
  rule: LogicRuleDef;
  index: number;
  q: QuestionDef;
  qIndex: number;
  regions: RegionOption[];
  onChange: (r: LogicRuleDef) => void;
  onRemove: () => void;
}

function RuleCard({ id, rule, index, q, qIndex, regions, onChange, onRemove }: RuleCardProps) {
  const t = useTranslations("surveys.logic");
  const s = useBuilder();
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id, disabled: s.readOnly });
  const allowedKeys = s.questions.slice(0, qIndex + 1).map((x) => x.key);
  const later = s.questions.slice(qIndex + 1);
  const targetIndex = s.questions.findIndex((x) => x.key === rule.targetKey);
  const backwards = rule.action === "GO_TO" && rule.targetKey != null && targetIndex >= 0 && targetIndex <= qIndex;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("space-y-3 rounded-xl border p-3", backwards ? "border-red-400 bg-red-50/40 dark:border-red-500/50 dark:bg-red-500/5" : "border-gray-200 dark:border-gray-800")}
    >
      <div className="flex items-center gap-2">
        {!s.readOnly && (
          <span className="cursor-grab touch-none text-gray-400" aria-label={t("dragRule")} {...attributes} {...listeners}>
            <GripVerticalIcon className="size-4" />
          </span>
        )}
        <span className="flex-1 text-sm font-semibold text-gray-800 dark:text-white/90">{t("rule", { n: index + 1 })}</span>
        {!s.readOnly && (
          <Button variant="ghost" size="icon-xs" aria-label={t("removeRule")} onClick={onRemove} className="text-red-500">
            <TrashBinIcon className="size-4" />
          </Button>
        )}
      </div>
      <ConditionGroupEditor
        group={{ match: rule.match, conditions: rule.conditions }}
        currentKey={q.key}
        allowedKeys={allowedKeys}
        regions={regions}
        readOnly={s.readOnly}
        onChange={(g) => onChange({ ...rule, match: g.match, conditions: g.conditions })}
      />
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
        <span>{t("then")}</span>
        <OptionSelect
          size="sm"
          className="w-32"
          ariaLabel={t("then")}
          value={rule.action}
          disabled={s.readOnly}
          options={[{ value: "GO_TO", label: t("goTo") }, { value: "END", label: t("end") }]}
          onChange={(a) => onChange({ ...rule, action: a as "GO_TO" | "END", targetKey: a === "END" ? null : (later[0]?.key ?? null) })}
        />
        {rule.action === "GO_TO" &&
          (later.length === 0 && !backwards ? (
            <span className="text-xs text-gray-500">{t("noLater")}</span>
          ) : (
            <OptionSelect
              size="sm"
              className="min-w-0 flex-1"
              ariaLabel={t("chooseTarget")}
              value={rule.targetKey ?? ""}
              placeholder={t("chooseTarget")}
              disabled={s.readOnly}
              options={later.map((x) => {
                const n = s.questions.findIndex((y) => y.key === x.key) + 1;
                return { value: x.key, label: `Q${n}. ${questionTitle(x, s.language, s.defaultLanguage)}`.slice(0, 60) };
              })}
              onChange={(k) => onChange({ ...rule, targetKey: k })}
            />
          ))}
      </div>
      {backwards && <p className="text-xs text-red-600 dark:text-red-400">{t("backwards")}</p>}
    </div>
  );
}

export default function LogicTab({ q, regions }: { q: QuestionDef; regions: RegionOption[] }) {
  const t = useTranslations("surveys.logic");
  const s = useBuilder();
  const qIndex = s.questions.findIndex((x) => x.key === q.key);
  const next = s.questions[qIndex + 1];
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const ids = q.rules.map((_, i) => `rule-${i}`);
  const save = (rules: LogicRuleDef[], coalesce?: string) => s.edit((c) => setRules(c, q.key, rules), coalesce);

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    save(arrayMove(q.rules, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };

  return (
    <div className="space-y-3">
      <DndContext id={`rules-${q.key}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {q.rules.map((rule, i) => (
            <RuleCard
              key={ids[i]}
              id={ids[i]}
              rule={rule}
              index={i}
              q={q}
              qIndex={qIndex}
              regions={regions}
              onChange={(r) => save(q.rules.map((x, j) => (j === i ? r : x)), `rule:${q.key}:${i}`)}
              onRemove={() => save(q.rules.filter((_, j) => j !== i))}
            />
          ))}
        </SortableContext>
      </DndContext>
      {!s.readOnly && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            save([
              ...q.rules,
              {
                match: "ALL",
                conditions: [{ source: "answer", questionKey: q.key, operator: ANSWER_OPS[q.type][0] }],
                action: next ? "GO_TO" : "END",
                targetKey: s.questions[qIndex + 2]?.key ?? next?.key ?? null,
              },
            ])
          }
        >
          <PlusIcon className="size-4" />
          {t("addRule")}
        </Button>
      )}
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {next ? t("otherwise", { next: `Q${qIndex + 2}` }) : t("otherwiseEnd")}
      </p>
    </div>
  );
}
