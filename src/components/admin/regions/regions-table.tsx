"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import RegionRow from "./region-row";
import type { RegionNode, RegionRow as Row } from "./types";

interface Actions {
  canUpdate: boolean;
  canCreate: boolean;
  canDelete: boolean;
  onEdit: (r: Row) => void;
  onToggle: (r: Row) => void;
  onDelete: (r: Row) => void;
  onAddDistrict: (r: Row) => void;
}

function DistrictRow({ row, actions }: { row: Row; actions: Actions }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id, disabled: !actions.canUpdate });
  return (
    <RegionRow
      row={row}
      {...actions}
      onEdit={() => actions.onEdit(row)}
      onToggle={() => actions.onToggle(row)}
      onDelete={() => actions.onDelete(row)}
      onAddDistrict={undefined}
      handle={{ attributes, listeners }}
      rowRef={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      dragging={isDragging}
    />
  );
}

/** A region with its districts: one <tbody> that drags as a whole. */
function RegionGroup({ node, actions }: { node: RegionNode; actions: Actions }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: node.id, disabled: !actions.canUpdate });
  return (
    <tbody ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className="divide-y divide-gray-100 border-b border-gray-100 dark:divide-gray-800 dark:border-gray-800">
      <RegionRow
        row={node}
        {...actions}
        onEdit={() => actions.onEdit(node)}
        onToggle={() => actions.onToggle(node)}
        onDelete={() => actions.onDelete(node)}
        onAddDistrict={() => actions.onAddDistrict(node)}
        handle={{ attributes, listeners }}
        dragging={isDragging}
      />
      <SortableContext items={node.districts.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        {node.districts.map((d) => (
          <DistrictRow key={d.id} row={d} actions={actions} />
        ))}
      </SortableContext>
    </tbody>
  );
}

/** The tree table; drag regions (with their districts) or districts within their region. */
export default function RegionsTable({ tree, actions, onReorder }: { tree: RegionNode[]; actions: Actions; onReorder: (ids: string[], next: RegionNode[]) => void }) {
  const t = useTranslations("regions");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = tree.findIndex((r) => r.id === active.id);
    if (from >= 0) {
      const to = tree.findIndex((r) => r.id === over.id);
      if (to < 0) return;
      const next = arrayMove(tree, from, to);
      onReorder(next.map((r) => r.id), next);
      return;
    }
    // A district: only within its own region.
    const parent = tree.find((r) => r.districts.some((d) => d.id === active.id));
    if (!parent) return;
    const a = parent.districts.findIndex((d) => d.id === active.id);
    const b = parent.districts.findIndex((d) => d.id === over.id);
    if (b < 0) return;
    const districts = arrayMove(parent.districts, a, b);
    onReorder(districts.map((d) => d.id), tree.map((r) => (r.id === parent.id ? { ...r, districts } : r)));
  };

  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              {(["name", "code", "type", "status", "usedBy", "actions"] as const).map((c) => (
                <th key={c} className={c === "actions" ? "py-3 ps-3 pe-6 text-end font-medium" : c === "name" ? "py-3 ps-6 pe-3 text-start font-medium" : "px-3 py-3 text-start font-medium"}>
                  {t(`cols.${c}`)}
                </th>
              ))}
            </tr>
          </thead>
          <SortableContext items={tree.map((r) => r.id)} strategy={verticalListSortingStrategy}>
            {tree.map((node) => (
              <RegionGroup key={node.id} node={node} actions={actions} />
            ))}
          </SortableContext>
        </table>
      </DndContext>
    </div>
  );
}
