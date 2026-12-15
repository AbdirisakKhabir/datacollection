"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GripVerticalIcon, XIcon } from "@/icons";
import { LIMITS, type OptionDef, type QuestionDef } from "@/server/survey-engine";
import { cn } from "@/utils";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { addOption, moveOption, removeOption, setAllowOther, setOptionLabel, type OptionList } from "../ops";
import { useBuilder } from "../store";

export type MarkKind = "radio" | "checkbox" | "number";

/** The empty radio circle or checkbox square shown before an option (or its number, for drop-downs). */
export function ChoiceMark({ multiple, kind, n, className }: { multiple?: boolean; kind?: MarkKind; n?: number; className?: string }) {
  if (kind === "number") return <span className={cn("w-5 shrink-0 text-end text-sm text-gray-500 dark:text-gray-400", className)}>{n}.</span>;
  if (kind === "checkbox") multiple = true;
  return (
    <span
      aria-hidden
      className={cn("size-4 shrink-0 border-2 border-gray-300 dark:border-gray-600", multiple ? "rounded-sm" : "rounded-full", className)}
    />
  );
}

interface OptionRowProps {
  q: QuestionDef;
  option: OptionDef;
  index: number;
  canRemove: boolean;
  list: OptionList;
  mark: MarkKind;
  onEnter: () => void;
}

function OptionRow({ q, option: o, index, canRemove, list, mark, onEnter }: OptionRowProps) {
  const t = useTranslations("surveys.props");
  const tb = useTranslations("surveys.builder");
  const s = useBuilder();
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: o.key, disabled: s.readOnly || o.isOther });
  const fallback = s.language !== s.defaultLanguage ? o.labels[s.defaultLanguage] : "";
  const label = list === "rows" ? tb("rowPlaceholder", { n: index + 1 }) : t("optionPlaceholder", { n: index + 1 });

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="group/option flex items-center gap-3">
      {!s.readOnly && !o.isOther ? (
        <span className="-ms-6 cursor-grab touch-none text-gray-300 opacity-0 group-hover/option:opacity-100 dark:text-gray-600" aria-label={t("options")} {...attributes} {...listeners}>
          <GripVerticalIcon className="size-4" />
        </span>
      ) : (
        <span className="-ms-6 w-4" />
      )}
      <ChoiceMark kind={mark} n={index + 1} />
      <Input
        id={`option-${q.key}-${o.key}`}
        variant="underline"
        value={o.labels[s.language] ?? ""}
        readOnly={s.readOnly}
        placeholder={fallback || label}
        aria-label={label}
        onChange={(e) => s.edit((c) => setOptionLabel(c, q.key, o.key, s.language, e.target.value, list), `opt:${q.key}:${o.key}:${s.language}`)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !o.isOther) {
            e.preventDefault();
            onEnter();
          }
        }}
        className={cn("h-9 flex-1", o.isOther && "italic")}
      />
      {!s.readOnly && canRemove && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("removeOption")}
          onClick={() => s.edit((c) => (o.isOther ? setAllowOther(c, q.key, false, s.languages) : removeOption(c, q.key, o.key, list)))}
        >
          <XIcon className="size-4" />
        </Button>
      )}
    </li>
  );
}

interface ChoiceOptionsProps {
  q: QuestionDef;
  /** Grid rows instead of the options (columns). */
  list?: OptionList;
  mark?: MarkKind;
  /** Offer "add Other" (single/multiple choice only). */
  allowOther?: boolean;
  /** Text of the add link (default "Add option" / "Add row"). */
  addLabel?: string;
}

/** Options (or grid rows) edited in place: type a label, Enter for the next one, drag to reorder. */
export default function ChoiceOptions({ q, list = "options", mark, allowOther = false, addLabel }: ChoiceOptionsProps) {
  const t = useTranslations("surveys");
  const s = useBuilder();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const items = q[list] ?? [];
  const regular = items.filter((o) => !o.isOther);
  const kind: MarkKind = mark ?? (q.type === "MULTIPLE_CHOICE" ? "checkbox" : "radio");
  const canAdd = !s.readOnly && items.length < (list === "rows" ? LIMITS.MAX_ROWS : LIMITS.MAX_OPTIONS);

  const add = () => {
    const before = new Set(items.map((o) => o.key));
    s.edit((c) => addOption(c, q.key, s.languages, list));
    const created = useBuilder.getState().questions.find((x) => x.key === q.key)?.[list]?.find((o) => !before.has(o.key));
    if (created) setTimeout(() => document.getElementById(`option-${q.key}-${created.key}`)?.focus(), 0);
  };

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((o) => o.key === e.active.id);
    const to = items.findIndex((o) => o.key === e.over!.id);
    if (items[to]?.isOther) return;
    s.edit((c) => moveOption(c, q.key, from, to, list));
  };

  return (
    <div className="ps-6">
      <DndContext id={`${list}-${q.key}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={items.map((o) => o.key)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-1">
            {items.map((o, i) => (
              <OptionRow key={o.key} q={q} option={o} index={i} list={list} mark={kind} canRemove={o.isOther || regular.length > 1} onEnter={add} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      {canAdd && (
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <ChoiceMark kind={kind} n={items.length + 1} />
          <button type="button" onClick={add} className="py-1.5 text-gray-500 hover:text-gray-800 hover:underline dark:text-gray-400 dark:hover:text-white/90">
            {addLabel ?? (list === "rows" ? t("builder.addRow") : t("props.addOption"))}
          </button>
          {allowOther && !q.allowOther && (
            <>
              <span className="text-gray-400 dark:text-gray-500">{t("builder.or")}</span>
              <button
                type="button"
                onClick={() => s.edit((c) => setAllowOther(c, q.key, true, s.languages))}
                className="py-1.5 font-medium text-brand-500 hover:underline dark:text-brand-400"
              >
                {t("builder.addOther")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
