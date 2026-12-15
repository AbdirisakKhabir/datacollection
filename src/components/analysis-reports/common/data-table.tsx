import { cn } from "@/utils";
import type { ReactNode } from "react";

export interface Column<T> {
  key: string;
  label: string;
  align?: "start" | "end";
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string;
  empty: string;
  /** A last row with totals. */
  footer?: ReactNode[];
}

/** A plain report table: header, rows, optional totals row. */
export default function DataTable<T>({ columns, rows, rowKey, empty, footer }: DataTableProps<T>) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">{empty}</p>;
  const align = (c: Column<T>) => (c.align === "end" ? "text-end" : "text-start");
  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {columns.map((c) => (
              <th key={c.key} className={cn("px-3 py-2.5 font-medium whitespace-nowrap first:ps-0 last:pe-0", align(c))}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)}>
              {columns.map((c) => (
                <td key={c.key} className={cn("px-3 py-2 text-gray-700 first:ps-0 last:pe-0 dark:text-gray-300", align(c))}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="border-t border-gray-200 font-semibold text-gray-800 dark:border-gray-700 dark:text-white/90">
              {footer.map((f, i) => (
                <td key={i} className={cn("px-3 py-2 first:ps-0 last:pe-0", align(columns[i]))}>
                  {f}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
