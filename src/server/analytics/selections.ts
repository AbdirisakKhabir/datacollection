import { splitGridCell } from "../survey-engine";

/**
 * answer_selections rows for one answer: one per chosen option; grid cells
 * ("row:column") keep the row in rowKey. File ids are not options.
 */
export function selectionRows(type: string, valueOptions: unknown): { optionKey: string; rowKey: string | null }[] {
  if (type === "FILE_UPLOAD" || !Array.isArray(valueOptions)) return [];
  return (valueOptions as unknown[]).map((v) => {
    const key = String(v);
    if (type !== "CHOICE_GRID" && type !== "CHECKBOX_GRID") return { optionKey: key, rowKey: null };
    const { row, column } = splitGridCell(key);
    return { optionKey: column, rowKey: row };
  });
}
