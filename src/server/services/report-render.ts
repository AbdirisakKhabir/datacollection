import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { signPrintToken } from "../report-token";
import type { ReportData } from "./report-data";
import { localStamp } from "../analytics/dates";
import { hasMsg, msg } from "../messages";
import { addCompareSheet, addCrosstabSheet, addQuestionSheet, addSeriesSheet, addSummarySheet, addTextSheet, newWorkbook, workbookBuffer, type TextRow } from "./report-excel";

/** PDF and Excel files for a report (spec §9.2, §9.3). */

export const PDF_TIMEOUT = 60_000;

let browser: Promise<Browser> | null = null;
function getBrowser() {
  // One headless Chromium for the process; started on first use.
  browser ??= chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined }).catch((e) => {
    browser = null;
    throw e;
  });
  return browser;
}

function baseUrl() {
  return (process.env.REPORT_RENDER_URL || process.env.AUTH_URL || "http://localhost:3000").replace(/\/$/, "");
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

let logo: string | null = null;
function logoDataUri() {
  logo ??= `data:image/png;base64,${readFileSync(path.join(process.cwd(), "public/images/logo/telesom-logo.png")).toString("base64")}`;
  return logo;
}

/** Opens the print page with a one-time token and prints it to A4. */
export async function renderPdf(reportId: string, userId: string, title: string, watermark = "Telesom – Internal"): Promise<Buffer> {
  const b = await getBrowser();
  const context = await b.newContext();
  try {
    const page = await context.newPage();
    const url = `${baseUrl()}/print/reports/${reportId}?token=${encodeURIComponent(signPrintToken(reportId, userId))}`;
    const res = await page.goto(url, { waitUntil: "networkidle", timeout: PDF_TIMEOUT });
    if (!res || !res.ok()) throw new Error(`Print page failed (${res?.status() ?? "no response"})`);
    await page.waitForSelector("[data-report-ready]", { timeout: PDF_TIMEOUT });
    await page.waitForTimeout(300); // charts measure their containers
    const font = "font-family: Arial, sans-serif; font-size: 8px; color: #667085; width: 100%; padding: 0 14mm;";
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      margin: { top: "22mm", bottom: "18mm", left: "14mm", right: "14mm" },
      headerTemplate: `<div style="${font} display: flex; align-items: center; justify-content: space-between;"><img src="${logoDataUri()}" style="height: 9mm;" /><span>${escape(title)}</span></div>`,
      footerTemplate: `<div style="${font} display: flex; justify-content: space-between;"><span>${escape(watermark)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    });
    return Buffer.from(pdf);
  } finally {
    await context.close();
  }
}

/** A4 PDF from plain HTML (access review records and similar). The footer carries the watermark. */
export async function renderHtmlPdf(html: string, title: string, watermark: string): Promise<Buffer> {
  const b = await getBrowser();
  const context = await b.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: PDF_TIMEOUT });
    const font = "font-family: Arial, sans-serif; font-size: 8px; color: #667085; width: 100%; padding: 0 14mm;";
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      margin: { top: "22mm", bottom: "18mm", left: "14mm", right: "14mm" },
      headerTemplate: `<div style="${font} display: flex; align-items: center; justify-content: space-between;"><img src="${logoDataUri()}" style="height: 9mm;" /><span>${escape(title)}</span></div>`,
      footerTemplate: `<div style="${font} display: flex; justify-content: space-between;"><span>${escape(watermark)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    });
    return Buffer.from(pdf);
  } finally {
    await context.close();
  }
}

/**
 * The report as Excel: the same sections, filters and numbers as the PDF,
 * with exact percentages and every text answer (see buildReportData's textLimit).
 */
export async function renderExcel(data: ReportData, watermark?: string): Promise<Buffer> {
  const wb = newWorkbook(watermark);
  const s = data.summary;
  addSummarySheet(wb, s, {
    title: data.title,
    survey: `${data.survey.code} ${data.survey.title}`,
    filters: `${data.filtersText} (${data.rangeText})`,
    generated: localStamp(new Date(data.generatedAt)),
  });
  const byKey = new Map(data.questions.map((q) => [q.key, q]));
  const sourceLabel = (x: string) => (hasMsg(`share.sources.${x}`) ? msg(`share.sources.${x}`) : hasMsg(`responses.channels.${x}`) ? msg(`responses.channels.${x}`) : x);
  const regionLabel = (x: string) => (x === "—" ? msg("reports.doc.notGiven") : x);
  const textQuestions = new Set<string>();

  for (const sec of data.sections) {
    switch (sec.type) {
      case "overTime":
        addSeriesSheet(wb, msg(s.overTimeUnit === "week" ? "reports.doc.overTimeWeekly" : "reports.doc.overTime"), msg("reports.excel.date"), s.overTime);
        break;
      case "byRegion":
        addSeriesSheet(wb, msg("reports.doc.byRegion"), msg("results.filters.region"), s.byRegion.map((p) => ({ ...p, label: regionLabel(p.label) })), s.completed);
        break;
      case "bySource":
        addSeriesSheet(wb, msg("reports.doc.bySource"), msg("reports.excel.source"), s.bySource.map((p) => ({ ...p, label: sourceLabel(p.label) })), s.completed);
        break;
      case "question":
        if (sec.questionKey && byKey.has(sec.questionKey)) addQuestionSheet(wb, byKey.get(sec.questionKey)!);
        break;
      case "crosstab":
        if (data.crosstabs[sec.id]) addCrosstabSheet(wb, data.crosstabs[sec.id]);
        break;
      case "comparison": {
        const c = data.comparisons[sec.id];
        if (c) addCompareSheet(wb, msg("reports.doc.comparison", { a: c.a.label, b: c.b.label }), c);
        break;
      }
      case "texts":
        for (const key of sec.questionKey ? [sec.questionKey] : Object.keys(data.texts)) textQuestions.add(key);
        break;
    }
  }

  const texts: TextRow[] = [...textQuestions].flatMap((key) =>
    (data.texts[key] ?? []).map((r) => ({ question: key, ref: r.ref, text: r.text, region: r.region, language: r.language, at: new Date(r.at) })),
  );
  if (texts.length) addTextSheet(wb, msg("reports.excel.textAnswers"), texts);
  return workbookBuffer(wb);
}

/** "Network Satisfaction – November 2026.pdf": spaces kept, unsafe characters removed. */
export function reportFilename(title: string, format: "PDF" | "XLSX") {
  return `${title.replace(/[\\/:*?"<>|_]+/g, " ").replace(/\s+/g, " ").trim() || "Report"}.${format === "PDF" ? "pdf" : "xlsx"}`;
}
