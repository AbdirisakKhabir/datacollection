import type { QuestionResult } from "./analytics-types";

export interface ResultRow {
  label: string;
  count: number;
  pct: number | null;
}

/** One line per option, value or grid cell ("Row · Column"): the table view, Copy table and Excel. */
export function resultRows(q: QuestionResult): ResultRow[] {
  if (q.options) return q.options.map((o) => ({ label: o.label, count: o.count, pct: o.pct }));
  if (q.grid) {
    const columns = q.grid.columns;
    return q.grid.rows.flatMap((r) => columns.map((c, i) => ({ label: `${r.label} · ${c.label}`, count: r.counts[i], pct: r.pcts[i] })));
  }
  if (q.type === "NUMBER")
    return (q.histogram ?? []).map((b) => ({
      label: b.from === b.to ? String(b.from) : `${b.from}–${b.to}`,
      count: b.count,
      pct: q.answered ? Math.round((b.count / q.answered) * 1000) / 10 : null,
    }));
  return (q.distribution ?? []).map((d) => ({ label: String(d.value), count: d.count, pct: d.pct }));
}
