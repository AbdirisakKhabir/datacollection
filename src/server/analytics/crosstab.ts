import { Prisma } from "@/generated/prisma/client";
import { CROSSTAB_COLUMN_TYPES, CROSSTAB_ROW_TYPES, type CrosstabResult } from "@/lib/analytics-types";
import type { AnalyticsFilter, CrosstabField } from "@/lib/validation/analytics";
import { SHARE_SOURCES } from "@/lib/validation/share-link";
import { db } from "../db";
import { ValidationError } from "../errors";
import { msg } from "../messages";
import type { SurveyDefinition } from "../survey-engine";
import { optionLabels, questionLabel } from "./aggregate";
import type { Scope } from "./countable";
import { responseSql } from "./filters";
import type { MergedQuestion } from "./questions";
import { average, nps } from "./scores";

const NONE = "__none";
const ROW_TYPES = CROSSTAB_ROW_TYPES;
const COLUMN_TYPES = CROSSTAB_COLUMN_TYPES;

interface Dim {
  join: Prisma.Sql;
  value: Prisma.Sql;
}

function questionDim(q: MergedQuestion, alias: string, left: boolean): Dim {
  const a = Prisma.raw(alias);
  const kind = Prisma.raw(left ? "LEFT JOIN" : "JOIN");
  if (q.type === "RATING" || q.type === "NPS") {
    return {
      join: Prisma.sql`${kind} answers ${a} ON ${a}.responseId = r.id AND ${a}.questionKey = ${q.key} AND ${a}.valueNumber IS NOT NULL`,
      value: Prisma.sql`CAST(${a}.valueNumber AS CHAR)`,
    };
  }
  return {
    join: Prisma.sql`${kind} answer_selections ${a} ON ${a}.responseId = r.id AND ${a}.questionKey = ${q.key}`,
    value: Prisma.sql`${a}.optionKey`,
  };
}

function fieldDim(field: CrosstabField): Dim {
  switch (field) {
    case "region":
      return { join: Prisma.empty, value: Prisma.sql`r.regionId` };
    case "customerType":
      return { join: Prisma.empty, value: Prisma.sql`r.customerType` };
    case "channel":
      return { join: Prisma.empty, value: Prisma.sql`r.channel` };
    case "source":
      return { join: Prisma.sql`LEFT JOIN share_links csl ON csl.id = r.shareLinkId`, value: Prisma.sql`COALESCE(csl.source, r.channel)` };
    case "agent":
      return { join: Prisma.empty, value: Prisma.sql`r.collectedById` };
    case "month":
      return { join: Prisma.empty, value: Prisma.sql`DATE_FORMAT(DATE_ADD(r.completedAt, INTERVAL 3 HOUR), '%Y-%m')` };
  }
}

const NPS_GROUPS = ["promoters", "passives", "detractors"] as const;
const npsGroup = (v: number) => (v >= 9 ? "promoters" : v >= 7 ? "passives" : "detractors");

function rowItems(def: SurveyDefinition, q: MergedQuestion, language: string) {
  if (q.type === "NPS") return NPS_GROUPS.map((g) => ({ key: g, label: msg(`analytics.npsGroups.${g}`) }));
  if (q.type === "RATING") return [1, 2, 3, 4, 5].map((v) => ({ key: String(v), label: String(v) }));
  return optionLabels(def, q, language).map((o) => ({ key: o.key, label: o.label }));
}

async function fieldLabels(field: CrosstabField, keys: string[]) {
  const label = (k: string) => {
    if (k === NONE) return msg("analytics.notGiven");
    switch (field) {
      case "customerType":
        return msg(`responses.customerTypes.${k}`);
      case "channel":
        return msg(`responses.channels.${k}`);
      case "source":
        return (SHARE_SOURCES as readonly string[]).includes(k) ? msg(`share.sources.${k}`) : msg(`responses.channels.${k}`);
      case "month": {
        const [y, m] = k.split("-").map(Number);
        return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
      }
      default:
        return k;
    }
  };
  if (field === "region") {
    const regions = await db.region.findMany({ where: { id: { in: keys } }, select: { id: true, name: true } });
    return keys.map((k) => ({ key: k, label: k === NONE ? msg("analytics.notGiven") : (regions.find((r) => r.id === k)?.name ?? k) }));
  }
  if (field === "agent") {
    const users = await db.user.findMany({ where: { id: { in: keys } }, select: { id: true, name: true } });
    return keys.map((k) => ({ key: k, label: k === NONE ? msg("analytics.notField") : (users.find((u) => u.id === k)?.name ?? k) }));
  }
  return keys.map((k) => ({ key: k, label: label(k) }));
}

export async function crosstab(
  scope: Scope,
  surveyId: string,
  def: SurveyDefinition,
  questions: MergedQuestion[],
  input: { rowKey: string; column: { kind: "question"; key: string } | { kind: "field"; field: CrosstabField }; filters: AnalyticsFilter },
  language: string,
): Promise<CrosstabResult> {
  const rowQ = questions.find((q) => q.key === input.rowKey);
  if (!rowQ || !ROW_TYPES.includes(rowQ.type)) throw new ValidationError({ rowKey: [msg("api.crosstabRowType")] });
  let colQ: MergedQuestion | undefined;
  if (input.column.kind === "question") {
    const key = input.column.key;
    colQ = questions.find((q) => q.key === key);
    if (!colQ || !COLUMN_TYPES.includes(colQ.type) || colQ.key === rowQ.key) throw new ValidationError({ column: [msg("api.crosstabColumnType")] });
  }

  const where = responseSql(scope, { ...input.filters, includePartial: false }, { surveyId });
  const row = questionDim(rowQ, "xr", false);
  const col = colQ ? questionDim(colQ, "xc", true) : fieldDim((input.column as { field: CrosstabField }).field);

  const [cells, bases] = await Promise.all([
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT ${row.value} AS rv, COALESCE(${col.value}, ${NONE}) AS cv, COUNT(*) AS n
      FROM responses r ${row.join} ${col.join}
      WHERE ${where}
      GROUP BY rv, cv`,
    // Respondents per column who answered the row question (base for multiple choice).
    db.$queryRaw<Record<string, unknown>[]>`
      SELECT COALESCE(${col.value}, ${NONE}) AS cv, COUNT(DISTINCT r.id) AS n
      FROM responses r JOIN answers xa ON xa.responseId = r.id AND xa.questionKey = ${rowQ.key} AND xa.status = 'ANSWERED' ${col.join}
      WHERE ${where}
      GROUP BY cv`,
  ]);

  // Rows: NPS values fold into their three groups.
  const rowKeyOf = (v: string) => (rowQ.type === "NPS" ? npsGroup(Number(v)) : v);
  const rows = rowItems(def, rowQ, language);
  const colKeys = colQ
    ? [
        ...(colQ.type === "NPS"
          ? NPS_GROUPS
          : colQ.type === "RATING"
            ? ["1", "2", "3", "4", "5"]
            : optionLabels(def, colQ, language).map((o) => o.key)),
        NONE,
      ]
    : [...new Set(cells.map((c) => String(c.cv)))].sort((a, b) => (a === NONE ? 1 : b === NONE ? -1 : a.localeCompare(b)));
  const columns = colQ
    ? colKeys.map((k) =>
        k === NONE
          ? { key: k, label: msg("analytics.notGiven") }
          : colQ!.type === "NPS"
            ? { key: k, label: msg(`analytics.npsGroups.${k}`) }
            : colQ!.type === "RATING"
              ? { key: k, label: k }
              : { key: k, label: optionLabels(def, colQ!, language).find((o) => o.key === k)!.label },
      )
    : await fieldLabels((input.column as { field: CrosstabField }).field, colKeys);
  const colKeyOf = (v: string) => (colQ?.type === "NPS" && v !== NONE ? npsGroup(Number(v)) : v);

  const counts = rows.map(() => columns.map(() => 0));
  const raw = columns.map(() => ({}) as Record<number, number>); // per column distribution of the row values
  for (const c of cells) {
    const ri = rows.findIndex((r) => r.key === rowKeyOf(String(c.rv)));
    const ci = columns.findIndex((x) => x.key === colKeyOf(String(c.cv)));
    if (ri < 0 || ci < 0) continue;
    counts[ri][ci] += Number(c.n);
    if (rowQ.type === "RATING" || rowQ.type === "NPS") raw[ci][Number(c.rv)] = (raw[ci][Number(c.rv)] ?? 0) + Number(c.n);
  }
  const columnBases = columns.map(() => 0);
  for (const b of bases) {
    const ci = columns.findIndex((x) => x.key === colKeyOf(String(b.cv)));
    if (ci >= 0) columnBases[ci] += Number(b.n);
  }
  // Drop an empty "not given" column.
  const keep = columns.map((c, i) => c.key !== NONE || counts.some((r) => r[i] > 0));
  const filt = <T,>(list: T[]) => list.filter((_, i) => keep[i]);

  const finalCounts = counts.map(filt);
  const multi = rowQ.type === "MULTIPLE_CHOICE";
  return {
    rowKey: rowQ.key,
    rowText: questionLabel(def, rowQ, language),
    columnLabel: colQ ? questionLabel(def, colQ, language) : msg(`analytics.fields.${(input.column as { field: string }).field}`),
    rows,
    columns: filt(columns),
    counts: finalCounts,
    rowTotals: finalCounts.map((r) => r.reduce((a, b) => a + b, 0)),
    columnTotals: filt(columns).map((_, ci) => (multi ? filt(columnBases)[ci] : finalCounts.reduce((s, r) => s + r[ci], 0))),
    columnBases: filt(columnBases),
    total: multi ? filt(columnBases).reduce((a, b) => a + b, 0) : finalCounts.flat().reduce((a, b) => a + b, 0),
    multi,
    scoreRow:
      rowQ.type === "RATING"
        ? { label: msg("analytics.average"), values: filt(raw).map((d) => average(d)) }
        : rowQ.type === "NPS"
          ? { label: msg("analytics.npsScore"), values: filt(raw).map((d) => nps(d)?.score ?? null) }
          : null,
  };
}
