import { CROSSTAB_FIELDS, type CrosstabField } from "./validation/analytics";

/** A cross-tab column in URLs and saved reports: "field:region" or "q:<key>". */
export function parseColumn(column: string): { kind: "question"; key: string } | { kind: "field"; field: CrosstabField } {
  if (column.startsWith("q:")) return { kind: "question", key: column.slice(2) };
  const field = column.replace(/^field:/, "") as CrosstabField;
  return { kind: "field", field: CROSSTAB_FIELDS.includes(field) ? field : "region" };
}

export function formatColumn(c: { kind: "question"; key: string } | { kind: "field"; field: string }) {
  return c.kind === "question" ? `q:${c.key}` : `field:${c.field}`;
}
