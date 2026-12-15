import { PassThrough } from "node:stream";
import { readPhone } from "../security/crypto/field-crypto";
import { stringify } from "csv-stringify";
import ExcelJS from "exceljs";
import { answerColumns, questionColumns, type ExportAnswer } from "@/lib/response-export";
import type { ResponseExportQuery } from "@/lib/validation/response";
import type { CurrentUser } from "../authorize";
import { db } from "../db";
import { ValidationError } from "../errors";
import { msg } from "../messages";
import { formatNumber } from "../quality/checks";
import { excelLocalDate, localStamp } from "../analytics/dates";
import { questionText, stripFormatting, yesNoLabels, type QuestionDef, type SurveyDefinition } from "../survey-engine";
import { logActivity } from "./activity-log";
import { logger } from "../logger";
import { csvWatermarkLine, exportGate } from "../security/exports";
import { safeCsvRow, safeXlsxRow } from "../security/spreadsheet-safe";
import { countResponses, iterateResponses } from "./responses";
import { findSurveyForUser, loadDefinition } from "./surveys";

/** Spec §10.4: one survey per export, at most 100,000 rows. */
export const EXPORT_LIMIT = 100_000;

type Row = Record<string, string | number | Date | null>;

const FIXED_COLUMNS = [
  "response",
  "status",
  "quality",
  "test",
  "version",
  "channel",
  "language",
  "region",
  "customer_type",
  "phone",
  "link",
  "device",
  "browser",
  "started_at",
  "completed_at",
  "duration_seconds",
  "flags",
] as const;

/** CSV: dates as "2026-11-21 09:30" in Somaliland time. */
function csvRow(row: Row) {
  const out: Record<string, string | number | null> = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? localStamp(v) : v;
  return out;
}

/** Excel: real date cells showing Somaliland time (sortable and filterable). */
function xlsxRow(row: Row) {
  const out: Record<string, string | number | Date | null> = {};
  for (const [k, v] of Object.entries(row)) out[k] = v instanceof Date ? excelLocalDate(v) : v;
  return out;
}

/**
 * Questions from every version the exported responses used: the newest
 * version's order first, then questions only older versions had.
 */
export async function exportQuestions(surveyId: string, currentVersionId: string | null) {
  const versions = await db.response.groupBy({ by: ["versionId"], where: { surveyId, deletedAt: null } });
  const ids = [...new Set([currentVersionId, ...versions.map((v) => v.versionId)].filter(Boolean) as string[])];
  const defs = await Promise.all(ids.map((id) => loadDefinition(id)));
  // Options and grid rows only older versions had are kept too, so old answers
  // still show their labels instead of bare keys.
  const byKey = new Map<string, QuestionDef>();
  for (const def of defs) {
    for (const q of def.questions) {
      const known = byKey.get(q.key);
      if (!known) {
        byKey.set(q.key, { ...q, options: [...q.options], rows: q.rows ? [...q.rows] : undefined });
        continue;
      }
      if (known.type !== q.type) continue;
      for (const o of q.options) if (!known.options.some((x) => x.key === o.key)) known.options.push(o);
      for (const r of q.rows ?? []) if (!(known.rows ?? []).some((x) => x.key === r.key)) known.rows = [...(known.rows ?? []), r];
    }
  }
  return { questions: [...byKey.values()], def: defs[0] };
}

/** The Excel layout's columns: question texts as titles, answers in the survey's language (or option values). */
function excelAnswerColumns(questions: QuestionDef[], def: SurveyDefinition | undefined, lang: string, mode: string) {
  return answerColumns(
    questions,
    mode,
    lang,
    {
      question: (qq) => (def ? stripFormatting(questionText(def, qq, lang).text) : "") || qq.key,
      row: (_qq, r) => stripFormatting(r.labels[lang] ?? "") || r.value,
    },
    def && mode !== "values" ? (qq) => yesNoLabels(def, qq, mode) : undefined,
  );
}

/*
 * The answers sheet looks like a Google Forms response sheet ("Form
 * responses 1"): Timestamp first, then one column per question; the header
 * row highlighted, then banded rows with light borders.
 */
const HEADER_FILL = "FF1D428A"; // Telesom blue, white bold text
const BAND_FILL = "FFEEF3FB"; // every other row
const BORDER = { style: "thin" as const, color: { argb: "FFD0D5DD" } };
const CELL_BORDER = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
export const ANSWER_SHEET = "Form responses 1";
/** Never a question key (those are letters, digits and _). */
const TIMESTAMP = "__timestamp";

function answerSheetColumns(columns: { key: string; header: string }[]): Partial<ExcelJS.Column>[] {
  return [
    { header: "Timestamp", key: TIMESTAMP, width: 20, style: { numFmt: "dd/mm/yyyy hh:mm:ss" } },
    ...columns.map((c) => ({ header: c.header, key: c.key, width: Math.min(50, Math.max(16, c.header.length + 2)) })),
  ];
}

function styleAnswerHeader(head: ExcelJS.Row) {
  head.height = 32;
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = CELL_BORDER;
  });
}

/** Light borders on every cell of the row, and a band on every other row (row 2 is the first answer). */
function styleAnswerRow(row: ExcelJS.Row, width: number) {
  const banded = row.number % 2 === 1;
  for (let c = 1; c <= width; c++) {
    const cell = row.getCell(c);
    cell.border = CELL_BORDER;
    cell.alignment = { vertical: "top", wrapText: true };
    if (banded) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAND_FILL } };
  }
}

/** When the person answered: completion time, else when they started. */
const answeredAt = (r: { completedAt: Date | null; startedAt: Date }) => r.completedAt ?? r.startedAt;

/**
 * A "Responses" sheet in another workbook (the results Excel): the same
 * layout as the Excel responses export, for the given responses in order.
 * The caller picks the responses (its own filters and counting rules).
 */
export async function addAnswersSheet(wb: ExcelJS.Workbook, survey: { id: string; currentVersionId: string | null; defaultLanguage: string }, responseIds: string[]) {
  const { questions, def } = await exportQuestions(survey.id, survey.currentVersionId);
  const lang = def?.defaultLanguage ?? survey.defaultLanguage;
  const columns = excelAnswerColumns(questions, def, lang, def ? lang : "values");
  const sheet = wb.addWorksheet(ANSWER_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = answerSheetColumns(columns);
  styleAnswerHeader(sheet.getRow(1));
  for (let i = 0; i < responseIds.length; i += 1000) {
    const ids = responseIds.slice(i, i + 1000);
    const [rows, times] = await Promise.all([
      db.answer.findMany({
        where: { responseId: { in: ids } },
        select: { responseId: true, questionKey: true, status: true, valueText: true, valueNumber: true, valueOptions: true },
      }),
      db.response.findMany({ where: { id: { in: ids } }, select: { id: true, completedAt: true, startedAt: true } }),
    ]);
    const timeOf = new Map(times.map((r) => [r.id, answeredAt(r)]));
    const byResponse = new Map<string, Map<string, ExportAnswer>>();
    for (const a of rows) {
      const m = byResponse.get(a.responseId) ?? new Map<string, ExportAnswer>();
      m.set(a.questionKey, { status: a.status, valueText: a.valueText, valueNumber: a.valueNumber, valueOptions: (a.valueOptions as string[] | null) ?? null });
      byResponse.set(a.responseId, m);
    }
    for (const id of ids) {
      const answers = byResponse.get(id) ?? new Map<string, ExportAnswer>();
      const row: Row = { [TIMESTAMP]: timeOf.get(id) ?? null };
      for (const c of columns) row[c.key] = c.value(answers);
      styleAnswerRow(sheet.addRow(safeXlsxRow(xlsxRow(row))), columns.length + 1);
    }
  }
  return sheet;
}

export async function prepareExport(actor: CurrentUser, q: ResponseExportQuery, options: { reason?: string | null } = {}) {
  if (!q.surveyId) throw new ValidationError({ surveyId: [msg("api.exportNeedsSurvey")] }, msg("api.exportNeedsSurvey"));
  const survey = await findSurveyForUser(actor, q.surveyId);
  const total = await countResponses(actor, q);
  if (total > EXPORT_LIMIT) {
    const text = msg("api.exportTooLarge", { limit: EXPORT_LIMIT.toLocaleString("en") });
    throw new ValidationError({ dateFrom: [text] }, text);
  }
  const excel = q.format === "xlsx";
  // Phase 7 §9.2: step-up, the emergency switch, reason above the limit, approval for phone numbers
  // (only the CSV has them: the Excel holds the answers alone).
  const { watermark, reason } = await exportGate(actor, { kind: "responses", rows: total, includesPhones: !excel, surveyId: survey.id, reason: options.reason });
  const { questions, def } = await exportQuestions(survey.id, survey.currentVersionId);
  // Labels are in the survey's one language (the one its questions are written in).
  const lang = def?.defaultLanguage ?? survey.defaultLanguage;
  // Excel always shows the answers as written (e.g. "Bilaa sabab"); option values (codes) only go in the CSV when asked.
  const mode = !def ? "values" : excel || q.labels !== "values" ? lang : "values";
  const yesNo = def && mode !== "values" ? (qq: QuestionDef) => yesNoLabels(def, qq, mode) : undefined;
  // Excel: one column per question, titled with the question, answers only.
  // CSV: the full technical file (response details, question keys, option columns).
  const columns = excel ? excelAnswerColumns(questions, def, lang, mode) : questionColumns(questions, mode, lang, yesNo);

  await logActivity(
    {
      action: "exported",
      module: "responses",
      subject: { type: "Survey", id: survey.id, label: `${survey.code} ${survey.title}` },
      description: msg("activity.responses.exported", { count: total.toLocaleString("en"), code: survey.code, format: q.format.toUpperCase() }),
      changes: { filters: JSON.parse(JSON.stringify(q)), rows: total, ...(reason ? { reason } : {}) },
    },
    { actor: { id: actor.id, name: actor.name } },
  );

  const header: { key: string; header: string }[] = [
    ...(excel ? [] : FIXED_COLUMNS.map((c) => ({ key: c, header: c }))),
    ...columns.map((c) => ({ key: c.key, header: c.header })),
  ];

  async function* rows(): AsyncGenerator<Row> {
    for await (const batch of iterateResponses(actor, q)) {
      for (const r of batch) {
        const answers = new Map<string, ExportAnswer>(
          r.answers.map((a) => [
            a.questionKey,
            { status: a.status, valueText: a.valueText, valueNumber: a.valueNumber, valueOptions: (a.valueOptions as string[] | null) ?? null },
          ]),
        );
        const row: Row = {};
        for (const c of columns) row[c.key] = c.value(answers);
        if (excel) {
          row[TIMESTAMP] = answeredAt(r);
          yield row;
          continue;
        }
        Object.assign(row, {
          response: formatNumber(r.number),
          status: r.status,
          quality: r.qualityStatus,
          test: r.isTest ? 1 : 0,
          version: r.version.versionNo,
          channel: r.channel,
          language: r.language,
          region: r.region?.name ?? null,
          customer_type: r.customerType,
          phone: readPhone(r),
          link: r.shareLink?.name ?? null,
          device: r.deviceType,
          browser: r.browser,
          started_at: r.startedAt,
          completed_at: r.completedAt,
          duration_seconds: r.durationSeconds,
          flags: r.flags.map((f) => f.code).join("; ") || null,
        });
        yield row;
      }
    }
  }

  const stamp = localStamp(new Date()).slice(0, 10);
  return { survey, total, header, rows, watermark, filename: `${survey.code}-responses-${stamp}.${q.format}` };
}

type Prepared = Awaited<ReturnType<typeof prepareExport>>;

/** Pipes a Node stream into a web ReadableStream. */
function toWeb(node: PassThrough) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      node.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
      node.on("end", () => controller.close());
      node.on("error", (e) => controller.error(e));
    },
    cancel() {
      node.destroy();
    },
  });
}

export async function csvStream(p: Prepared) {
  // BOM so Excel opens UTF-8 (Somali text) correctly, then the watermark comment line.
  const out = new PassThrough();
  out.write("﻿");
  out.write(await csvWatermarkLine(p.watermark));
  const csv = stringify({ header: true, columns: p.header });
  csv.pipe(out);
  (async () => {
    try {
      for await (const row of p.rows()) {
        if (!csv.write(safeCsvRow(csvRow(row)))) await new Promise((resolve) => csv.once("drain", resolve));
      }
    } catch (error) {
      logger.error({ err: error }, "CSV export failed");
    } finally {
      csv.end();
    }
  })();
  return toWeb(out);
}

/**
 * Excel: one "Form responses 1" sheet only. Row 1 holds Timestamp and the questions on a
 * highlighted background; each row below is one respondent's answers. The
 * watermark (Phase 7 §9.2) stays in the file properties, not as a sheet.
 */
export function xlsxStream(p: Prepared) {
  const out = new PassThrough();
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true, useSharedStrings: false });
  wb.creator = "Telesom Data Collection";
  wb.lastModifiedBy = p.watermark.slice(0, 250);
  wb.subject = p.watermark.slice(0, 250);
  wb.description = p.watermark.slice(0, 250);
  wb.keywords = "Telesom Confidential";
  (async () => {
    try {
      const sheet = wb.addWorksheet(ANSWER_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
      sheet.columns = answerSheetColumns(p.header);
      const head = sheet.getRow(1);
      styleAnswerHeader(head);
      head.commit();
      for await (const row of p.rows()) {
        const added = sheet.addRow(safeXlsxRow(xlsxRow(row)));
        styleAnswerRow(added, p.header.length + 1);
        added.commit();
      }
      sheet.commit();
      await wb.commit();
    } catch (error) {
      logger.error({ err: error }, "Excel export failed");
      out.destroy(error as Error);
    }
  })();
  return toWeb(out);
}
