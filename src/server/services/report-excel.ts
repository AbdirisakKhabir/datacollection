import ExcelJS from "exceljs";
import { TEXT_RESULT_TYPES, type CompareResult, type CrosstabResult, type QuestionResult, type SummaryResult } from "@/lib/analytics-types";
import { resultRows } from "@/lib/result-rows";
import { excelLocalDate } from "../analytics/dates";
import { msg } from "../messages";

/**
 * Excel sheets for results and reports (spec §9.3): Telesom green header
 * rows, frozen header, set widths, numbers as numbers, percentages as
 * real Excel percentages.
 */
const GREEN = "FF009639";

export function newWorkbook(watermark?: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Telesom Data Collection";
  wb.created = new Date();
  if (watermark) addWatermarkSheet(wb, watermark);
  return wb;
}

/**
 * Phase 7 §9.2: "Exported by … – Telesom Confidential" as the first sheet
 * and in the file properties. Works for normal and streaming workbooks.
 */
export function addWatermarkSheet(wb: { addWorksheet: ExcelJS.Workbook["addWorksheet"]; creator?: string; lastModifiedBy?: string; subject?: string; description?: string; keywords?: string }, watermark: string) {
  wb.lastModifiedBy = watermark.slice(0, 250);
  wb.subject = watermark.slice(0, 250);
  wb.description = watermark.slice(0, 250);
  wb.keywords = "Telesom Confidential";
  const sheet = wb.addWorksheet("Confidential");
  sheet.getColumn(1).width = 90;
  const row = sheet.addRow([watermark]);
  row.font = { bold: true, color: { argb: "FFB42318" } };
  sheet.addRow([msg("security.watermarkNote")]);
  return sheet;
}

/** Excel sheet names: ≤ 31 characters, no []:*?/\, unique. */
export function sheetName(wb: ExcelJS.Workbook, wanted: string) {
  const base = wanted.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 28) || "Sheet";
  let name = base;
  for (let i = 2; wb.getWorksheet(name); i++) name = `${base.slice(0, 26)} ${i}`;
  return name;
}

export function header(sheet: ExcelJS.Worksheet, row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GREEN } };
    cell.alignment = { vertical: "middle" };
  });
  sheet.views = [{ state: "frozen", ySplit: row.number }];
}

/** A percentage from the screen (0–100) as an Excel fraction. */
const pct = (v: number | null | undefined) => (v == null ? null : v / 100);
/** Exact share for Excel (the screen rounds to one decimal; Excel keeps the full value). */
const ratio = (count: number, base: number | null | undefined) => (base ? count / base : null);
const PCT = "0.0%";
const DATE_TIME = "yyyy-mm-dd hh:mm";

function measure(sheet: ExcelJS.Worksheet, label: string, value: number | string | null | undefined, format?: string) {
  const row = sheet.addRow([label, value ?? null]);
  if (format) row.getCell(2).numFmt = format;
  return row;
}

export interface SheetInfo {
  title: string;
  survey: string;
  filters: string;
  /** Local time, "2026-11-21 09:30". */
  generated: string;
}

export function addSummarySheet(wb: ExcelJS.Workbook, s: SummaryResult, info: SheetInfo) {
  const sheet = wb.addWorksheet(sheetName(wb, msg("reports.excel.summary")));
  sheet.columns = [{ width: 40 }, { width: 22 }, { width: 14 }];
  sheet.addRow([info.title]).font = { bold: true, size: 14 };
  sheet.addRow([msg("reports.excel.survey"), info.survey]);
  sheet.addRow([msg("reports.excel.filters"), info.filters]);
  sheet.addRow([msg("reports.excel.generated"), info.generated]);
  sheet.addRow([]);
  header(sheet, sheet.addRow([msg("reports.excel.measure"), msg("reports.excel.value")]));
  measure(sheet, msg("results.summary.completed"), s.completed);
  measure(sheet, msg("reports.excel.started"), s.started);
  measure(sheet, msg("results.summary.completionRate"), ratio(s.completed, s.started), PCT);
  measure(sheet, msg("reports.excel.medianSeconds"), s.medianSeconds);
  measure(sheet, msg("results.summary.flagged"), s.flagged);
  if (s.responseLimit != null) measure(sheet, msg("reports.excel.responseLimit"), s.responseLimit);
  if (s.nps) {
    measure(sheet, `NPS (${s.nps.key})`, s.nps.score);
    measure(sheet, msg("reports.excel.npsBase"), s.nps.n);
  }
  if (s.csat) {
    measure(sheet, `CSAT (${s.csat.key})`, pct(s.csat.value), PCT);
    measure(sheet, msg("reports.excel.averageRating"), s.csat.average);
    measure(sheet, msg("reports.excel.csatBase"), s.csat.n);
  }
  if (s.quotas.length) {
    sheet.addRow([]);
    header(sheet, sheet.addRow([msg("reports.excel.quotaRegion"), msg("reports.excel.quotaAchieved"), msg("reports.excel.quotaTarget")]));
    for (const q of s.quotas) sheet.addRow([q.region, q.achieved, q.target]);
  }
  if (s.findings.length) {
    sheet.addRow([]);
    header(sheet, sheet.addRow([msg("results.summary.findings")]));
    for (const f of s.findings) sheet.addRow([f]);
  }
  sheet.views = [];
  return sheet;
}

/** Completed responses per day/week, per region or per source, with the share of the total. */
export function addSeriesSheet(wb: ExcelJS.Workbook, title: string, labelHeader: string, points: { label: string; count: number }[], base?: number) {
  const sheet = wb.addWorksheet(sheetName(wb, title));
  sheet.columns = [{ width: 30 }, { width: 14 }, { width: 12 }];
  sheet.addRow([title]).font = { bold: true };
  header(sheet, sheet.addRow([labelHeader, msg("results.question.count"), "%"]));
  // The share is of `base` (completed responses, like the PDF) or of the points' total.
  const total = points.reduce((a, p) => a + p.count, 0);
  const of = base ?? total;
  for (const p of points) sheet.addRow([p.label, p.count, ratio(p.count, of)]).getCell(3).numFmt = PCT;
  const last = sheet.addRow([msg("results.crosstab.total"), total, ratio(total, of)]);
  last.font = { bold: true };
  last.getCell(3).numFmt = PCT;
  return sheet;
}

function answeredRows(sheet: ExcelJS.Worksheet, q: QuestionResult) {
  measure(sheet, msg("reports.excel.answered"), q.answered);
  measure(sheet, msg("reports.excel.skipped"), q.skipped);
}

/** The one sheet that holds every question's results, created on first use. */
function questionsSheet(wb: ExcelJS.Workbook) {
  const name = msg("reports.excel.questions");
  const existing = wb.getWorksheet(name);
  if (existing) return existing;
  const sheet = wb.addWorksheet(sheetName(wb, name));
  sheet.columns = [{ width: 48 }, { width: 14 }, { width: 12 }, { width: 10 }, { width: 18 }];
  return sheet;
}

/** Light blue band behind each question's title, so the blocks are easy to find. */
const QUESTION_FILL = "FFDCE6F5";

/**
 * One question, added below the previous ones on the "Questions" sheet (all
 * questions share one sheet). Percentages are exact (count ÷ people who
 * answered); text questions list `texts` (every answer) when given, else the
 * latest ones.
 */
export function addQuestionSheet(wb: ExcelJS.Workbook, q: QuestionResult, texts?: TextRow[]) {
  const sheet = questionsSheet(wb);
  if (sheet.rowCount > 0) sheet.addRow([]);
  const title = sheet.addRow([`${q.no}. ${q.text}`]);
  title.font = { bold: true, size: 12 };
  for (let c = 1; c <= 5; c++) title.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: QUESTION_FILL } };
  sheet.addRow([msg(`results.types.${q.type}`)]).font = { italic: true };
  answeredRows(sheet, q);
  sheet.addRow([]);

  if (TEXT_RESULT_TYPES.includes(q.type)) {
    if (texts) {
      textRows(sheet, texts);
    } else {
      header(sheet, sheet.addRow([msg("reports.excel.latestAnswers"), msg("reports.excel.date")]));
      for (const t of q.latestTexts ?? []) sheet.addRow([t.text, excelLocalDate(new Date(t.at))]).getCell(2).numFmt = DATE_TIME;
    }
    return sheet;
  }
  if (q.type === "FILE_UPLOAD") {
    sheet.addRow([msg("reports.excel.filesNote")]);
    return sheet;
  }

  if (q.grid) {
    const cols = q.grid.columns;
    header(sheet, sheet.addRow([msg("results.question.row"), ...cols.map((c) => c.label)]));
    sheet.addRow([msg("results.question.count")]).font = { italic: true };
    for (const r of q.grid.rows) sheet.addRow([r.label, ...r.counts]);
    sheet.addRow([]);
    sheet.addRow(["%"]).font = { italic: true };
    for (const r of q.grid.rows) {
      const row = sheet.addRow([r.label, ...r.counts.map((n) => ratio(n, q.answered))]);
      cols.forEach((_, i) => (row.getCell(i + 2).numFmt = PCT));
    }
  } else {
    const numeric = q.type === "NUMBER" || q.type === "LINEAR_SCALE" || q.type === "RATING" || q.type === "NPS";
    header(sheet, sheet.addRow([numeric ? msg("results.question.value") : msg("results.question.option"), msg("results.question.count"), "%"]));
    for (const { label, count } of resultRows(q)) {
      const row = sheet.addRow([label, count, ratio(count, q.answered)]);
      row.getCell(3).numFmt = PCT;
    }
  }
  sheet.addRow([]);

  if (q.type === "RATING") {
    const satisfied = (q.distribution ?? []).filter((d) => d.value >= 4).reduce((a, d) => a + d.count, 0);
    measure(sheet, msg("results.question.average"), q.average);
    measure(sheet, msg("results.question.csat"), ratio(satisfied, q.answered), PCT);
  }
  if (q.type === "NPS" && q.nps) {
    measure(sheet, msg("results.question.nps"), q.nps.score);
    for (const k of ["promoters", "passives", "detractors"] as const) measure(sheet, msg(`results.question.${k}`), ratio(q.nps[k], q.nps.n), PCT);
  }
  if (q.type === "NUMBER" || q.type === "LINEAR_SCALE") {
    for (const k of ["average", "median", "min", "max"] as const) measure(sheet, msg(`results.question.${k}`), q[k] ?? null);
  }
  if (q.type === "LINEAR_SCALE" && (q.lowLabel || q.highLabel)) {
    const ends = q.distribution ?? [];
    if (q.lowLabel && ends.length) measure(sheet, String(ends[0].value), q.lowLabel);
    if (q.highLabel && ends.length) measure(sheet, String(ends[ends.length - 1].value), q.highLabel);
  }
  if ((q.otherCount ?? 0) > 0) measure(sheet, msg("reports.excel.otherCount"), q.otherCount);
  if (q.type === "MULTIPLE_CHOICE" || q.type === "CHECKBOX_GRID") sheet.addRow([msg("results.question.multiNote")]);
  return sheet;
}

export function addCrosstabSheet(wb: ExcelJS.Workbook, x: CrosstabResult) {
  const sheet = wb.addWorksheet(sheetName(wb, `X ${x.rowKey}`));
  sheet.columns = [{ width: 34 }, ...x.columns.map(() => ({ width: 14 })), { width: 12 }];
  sheet.addRow([`${x.rowText} × ${x.columnLabel}`]).font = { bold: true };
  const block = (mode: "count" | "column" | "row") => {
    const title = msg(mode === "count" ? "results.crosstab.count" : mode === "column" ? "results.crosstab.columnPct" : "results.crosstab.rowPct");
    const value = (r: number, c: number) => (mode === "count" ? x.counts[r][c] : mode === "column" ? ratio(x.counts[r][c], x.columnTotals[c]) : ratio(x.counts[r][c], x.rowTotals[r]));
    // Same totals as the screen: counts; a row's share of everyone (column %); 100% (row %).
    const rowTotal = (r: number) => (mode === "count" ? x.rowTotals[r] : mode === "row" ? (x.rowTotals[r] ? 1 : null) : ratio(x.rowTotals[r], x.total));
    const columnTotal = (c: number) => (mode === "count" ? x.columnTotals[c] : mode === "column" ? (x.columnTotals[c] ? 1 : null) : ratio(x.columnTotals[c], x.total));
    sheet.addRow([]);
    sheet.addRow([title]).font = { italic: true };
    header(sheet, sheet.addRow(["", ...x.columns.map((c) => c.label), msg("results.crosstab.total")]));
    const lines = [
      ...x.rows.map((row, r) => [row.label, ...x.columns.map((_, c) => value(r, c)), rowTotal(r)]),
      [x.multi ? msg("results.crosstab.respondents") : msg("results.crosstab.total"), ...x.columns.map((_, c) => columnTotal(c)), mode === "count" ? x.total : null],
    ];
    lines.forEach((cells, i) => {
      const added = sheet.addRow(cells);
      if (i === lines.length - 1) added.font = { bold: true };
      if (mode !== "count") for (let c = 2; c <= cells.length; c++) added.getCell(c).numFmt = PCT;
    });
  };
  block("count");
  block("column");
  block("row");
  if (x.scoreRow) {
    sheet.addRow([]);
    sheet.addRow([x.scoreRow.label, ...x.scoreRow.values]).font = { bold: true };
  }
  if (x.multi) sheet.addRow([msg("results.question.multiNote")]);
  sheet.views = [];
  return sheet;
}

/** Two groups side by side: % of each answer and the difference in points. */
export function addCompareSheet(wb: ExcelJS.Workbook, title: string, c: CompareResult) {
  const sheet = wb.addWorksheet(sheetName(wb, title));
  sheet.columns = [{ width: 48 }, { width: 16 }, { width: 16 }, { width: 14 }];
  sheet.addRow([title]).font = { bold: true };
  measure(sheet, `${c.a.label}: ${msg("results.summary.completed")}`, c.a.completed);
  measure(sheet, `${c.b.label}: ${msg("results.summary.completed")}`, c.b.completed);
  const bKey = new Map(c.b.questions.map((q) => [q.key, q]));
  for (const qa of c.a.questions) {
    const qb = bKey.get(qa.key);
    if (!qb) continue;
    sheet.addRow([]);
    sheet.addRow([`${qa.no}. ${qa.text}`]).font = { bold: true };
    header(sheet, sheet.addRow([msg("results.compare.option"), c.a.label, c.b.label, msg("reports.excel.differencePoints")]));
    const rowsB = resultRows(qb);
    resultRows(qa).forEach((r, i) => {
      const a = ratio(r.count, qa.answered);
      const b = rowsB[i] ? ratio(rowsB[i].count, qb.answered) : null;
      const row = sheet.addRow([r.label, a, b, a != null && b != null ? (b - a) * 100 : null]);
      row.getCell(2).numFmt = PCT;
      row.getCell(3).numFmt = PCT;
      row.getCell(4).numFmt = "+0.0;-0.0;0.0";
    });
    measure(sheet, msg("reports.excel.answered"), `${qa.answered} / ${qb.answered}`);
    if (qa.average != null || qb.average != null) measure(sheet, msg("results.question.average"), `${qa.average ?? "–"} / ${qb.average ?? "–"}`);
  }
  sheet.views = [];
  return sheet;
}

export interface TextRow {
  ref: string;
  text: string;
  region: string | null;
  language: string;
  /** When the answer was given. */
  at: Date;
  /** The question, when one sheet holds several. */
  question?: string;
}

function textRows(sheet: ExcelJS.Worksheet, rows: TextRow[]) {
  const withQuestion = rows.some((r) => r.question);
  header(sheet, sheet.addRow([
    ...(withQuestion ? [msg("reports.excel.question")] : []),
    msg("reports.excel.response"),
    msg("reports.excel.answer"),
    msg("results.filters.region"),
    msg("results.filters.language"),
    msg("reports.excel.date"),
  ]));
  const offset = withQuestion ? 1 : 0;
  for (const r of rows) {
    const row = sheet.addRow([...(withQuestion ? [r.question ?? ""] : []), r.ref, r.text, r.region ?? "", r.language, excelLocalDate(r.at)]);
    row.getCell(5 + offset).numFmt = DATE_TIME;
    row.getCell(2 + offset).alignment = { wrapText: true, vertical: "top" };
  }
}

export function addTextSheet(wb: ExcelJS.Workbook, title: string, rows: TextRow[]) {
  const sheet = wb.addWorksheet(sheetName(wb, title));
  const withQuestion = rows.some((r) => r.question);
  sheet.columns = [...(withQuestion ? [{ width: 18 }] : []), { width: 12 }, { width: 80 }, { width: 18 }, { width: 10 }, { width: 18 }];
  textRows(sheet, rows);
  return sheet;
}

export async function workbookBuffer(wb: ExcelJS.Workbook) {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** RFC 5987 Content-Disposition keeping spaces and non-ASCII (en dash) in the name. */
export function attachment(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "-").replace(/"/g, "");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
