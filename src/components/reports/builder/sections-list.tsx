"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { ChatIcon, GripVerticalIcon, TrashBinIcon } from "@/icons";
import type { ReportSection } from "@/lib/validation/report";
import { cn } from "@/utils";
import { useTranslations } from "next-intl";
import { useState } from "react";

export interface BuilderSection extends ReportSection {
  enabled: boolean;
  label: string;
  /** Added by the user (cross-tab, comparison, texts): can be removed. */
  removable?: boolean;
}

interface RowProps {
  s: BuilderSection;
  onChange: (s: BuilderSection) => void;
  onRemove: () => void;
}

function Row({ s, onChange, onRemove }: RowProps) {
  const t = useTranslations("reports.builder");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const [open, setOpen] = useState(Boolean(s.comment));
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900", isDragging && "z-10 shadow-theme-lg")}>
      <div className="flex items-center gap-2 px-2 py-2">
        <button type="button" className="cursor-grab touch-none text-gray-400 hover:text-gray-600" aria-label={t("drag", { name: s.label })} {...attributes} {...listeners}>
          <GripVerticalIcon className="size-4" />
        </button>
        <Checkbox checked={s.enabled} onCheckedChange={(on) => onChange({ ...s, enabled: Boolean(on) })} aria-label={s.label} />
        <span className={cn("min-w-0 flex-1 truncate text-sm", s.enabled ? "text-gray-800 dark:text-white/90" : "text-gray-400")}>{s.label}</span>
        <Button variant="ghost" size="icon-xs" aria-label={t("comment")} onClick={() => setOpen(!open)} className={s.comment ? "text-brand-500" : undefined}>
          <ChatIcon className="size-4" />
        </Button>
        {s.removable && (
          <Button variant="ghost" size="icon-xs" aria-label={t("remove")} onClick={onRemove}>
            <TrashBinIcon className="size-4" />
          </Button>
        )}
      </div>
      {open && (
        <div className="border-t border-gray-100 p-2 dark:border-gray-800">
          <Textarea rows={3} maxLength={3000} value={s.comment ?? ""} placeholder={t("commentPlaceholder")} onChange={(e) => onChange({ ...s, comment: e.target.value })} aria-label={t("commentFor", { name: s.label })} />
        </div>
      )}
    </li>
  );
}

/** Tick, reorder (drag) and comment on report sections. */
export default function SectionsList({ sections, onChange }: { sections: BuilderSection[]; onChange: (s: BuilderSection[]) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = sections.findIndex((s) => s.id === e.active.id);
    const to = sections.findIndex((s) => s.id === e.over!.id);
    onChange(arrayMove(sections, from, to));
  };
  return (
    <DndContext id="report-sections" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="space-y-1.5">
          {sections.map((s) => (
            <Row key={s.id} s={s} onChange={(next) => onChange(sections.map((x) => (x.id === s.id ? next : x)))} onRemove={() => onChange(sections.filter((x) => x.id !== s.id))} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
