import ExcelJS from "exceljs";
import type { Mail as Transporter } from "nodemailer";
import { beforeAll, describe, expect, it } from "vitest";
import * as reportsRoute from "@/app/api/reports/route";
import * as reportRoute from "@/app/api/reports/[id]/route";
import { POST as generate } from "@/app/api/reports/[id]/generate/route";
import { GET as runRoute } from "@/app/api/report-runs/[id]/route";
import { GET as download } from "@/app/api/report-runs/[id]/download/route";
import * as schedulesRoute from "@/app/api/report-schedules/route";
import { POST as runNow } from "@/app/api/report-schedules/[id]/run-now/route";
import { POST as cron } from "@/app/api/cron/reports/route";
import { GET as overview } from "@/app/api/dashboard/overview/route";
import { GET as charts } from "@/app/api/dashboard/charts/route";
import { GET as resultsExport } from "@/app/api/surveys/[id]/results/export/route";
import { GET as questionsRoute } from "@/app/api/surveys/[id]/results/questions/route";
import type { QuestionResult } from "@/lib/analytics-types";
import { backfillAnalytics } from "@/server/analytics/backfill";
import { db } from "@/server/db";
import { setMailTransport } from "@/server/services/mailer";
import { runReportCron } from "@/server/services/report-schedules";
import { actAs, call, downloadOf, lastLog, makeUser } from "../helpers";
import { analyticsFixture } from "../analytics-fixture";

process.env.ANALYTICS_CACHE = "off";
process.env.STORAGE_DIR = `${process.cwd()}/storage/test-reports`;
process.env.CRON_SECRET = "test-cron";

let fx: Awaited<ReturnType<typeof analyticsFixture>>;
const sent: { to: string; subject: string; attachments: number }[] = [];

const reportBody = (over: Record<string, unknown> = {}) => ({
  title: "Network Satisfaction – November 2026",
  surveyId: fx.surveyId,
  language: "so",
  filters: { relativeRange: "surveyToDate" },
  sections: [
    { id: "c", type: "cover" },
    { id: "s", type: "summary", comment: "**Good** start.\n- More 4G in Sool" },
    { id: "q1", type: "question", questionKey: "q_network" },
    { id: "x1", type: "crosstab", questionKey: "q_network", column: "field:region" },
  ],
  ...over,
});

async function waitRun(id: string) {
  for (let i = 0; i < 100; i++) {
    const r = await call(runRoute, { params: { id } });
    if (r.body.data.status === "SUCCESS" || r.body.data.status === "FAILED") return r.body.data;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error("run did not finish");
}

async function sheetOf(buffer: ArrayBuffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(buffer) as unknown as ExcelJS.Buffer);
  return wb;
}

describe("reports", () => {
  beforeAll(async () => {
    fx = await analyticsFixture();
    process.env.SMTP_HOST = "smtp.test";
    setMailTransport({
      sendMail: async (m: { to: string; subject: string; attachments?: unknown[] }) => {
        sent.push({ to: m.to, subject: m.subject, attachments: m.attachments?.length ?? 0 });
        return {};
      },
    } as unknown as Transporter);
  });

  it("creates, reads, updates and deletes a report; private reports are hidden from others", async () => {
    const owner = await makeUser("Survey Manager");
    await actAs(owner);
    const created = await call(reportsRoute.POST, { method: "POST", body: reportBody() });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect((await lastLog({ subjectId: id }))?.description).toBe("Created report “Network Satisfaction – November 2026”");

    const other = await makeUser("Survey Manager");
    await actAs(other);
    expect((await call(reportRoute.GET, { params: { id } })).status).toBe(404);
    expect((await call(reportsRoute.GET)).body.data.some((r: { id: string }) => r.id === id)).toBe(false);

    await actAs(owner);
    const shared = await call(reportRoute.PATCH, { method: "PATCH", params: { id }, body: reportBody({ isShared: true, title: "Shared report" }) });
    expect(shared.body.data).toMatchObject({ isShared: true, title: "Shared report" });
    await actAs(other);
    expect((await call(reportRoute.GET, { params: { id } })).status).toBe(200);
    expect((await call(reportRoute.PATCH, { method: "PATCH", params: { id }, body: reportBody() })).status).toBe(403);
    await actAs(await makeUser("Admin"));
    expect((await call(reportRoute.DELETE, { method: "DELETE", params: { id } })).status).toBe(204);
    expect((await lastLog({ subjectId: id, action: "report_deleted" }))).not.toBeNull();
  });

  it("permissions: no reports.view / reports.export → 403 (Field Agent); dashboard still visible", async () => {
    await actAs(await makeUser("Viewer"));
    expect((await call(reportsRoute.GET)).status).toBe(200);
    await actAs(await makeUser("Field Agent"));
    expect((await call(reportsRoute.GET)).status).toBe(403);
    expect((await call(reportsRoute.POST, { method: "POST", body: reportBody() })).status).toBe(403);
    expect((await call(resultsExport, { url: "/api/x", params: { id: fx.surveyId } })).status).toBe(403);
    expect((await call(overview, { url: "/api/x" })).status).toBe(200); // dashboard.view
    await actAs(await makeUser("Survey Manager"));
  });

  it("generates an Excel report into history and downloads it", async () => {
    const created = await call(reportsRoute.POST, { method: "POST", body: reportBody() });
    const gen = await call(generate, { method: "POST", params: { id: created.body.data.id }, body: { format: "XLSX" } });
    expect(gen.status).toBe(202);
    const run = await waitRun(gen.body.data.id);
    expect(run).toMatchObject({ status: "SUCCESS", available: true, format: "XLSX" });
    const file = await download(new (await import("next/server")).NextRequest("http://localhost/x"), { params: Promise.resolve({ id: run.id }) });
    expect(file.headers.get("content-disposition")).toContain("Network%20Satisfaction%20%E2%80%93%20November%202026.xlsx");
    const wb = await sheetOf(await file.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Confidential", "Summary", "Questions", "X q_network"]);
    const q = wb.getWorksheet("Questions")!;
    // Title, type, answered/skipped as numbers, then the table: exact shares as real percentages.
    expect(q.getRow(2).values).toEqual([undefined, "Multiple choice"]);
    expect(q.getRow(3).values).toEqual([undefined, "Answered", 500]);
    expect(q.getRow(7).values).toEqual([undefined, "Good", 300, 0.6]);
    expect(q.getRow(7).getCell(3).numFmt).toBe("0.0%");
    expect((await lastLog({ action: "report_generated" }))?.description).toMatch(/as Excel/);
  });

  it("Excel report has every PDF section with exact numbers and the real answer dates", async () => {
    const created = await call(reportsRoute.POST, {
      method: "POST",
      body: reportBody({
        sections: [
          { id: "s", type: "summary" },
          { id: "t", type: "overTime" },
          { id: "r", type: "byRegion" },
          { id: "b", type: "bySource" },
          { id: "q1", type: "question", questionKey: "q_network" },
          { id: "cmp", type: "comparison", compare: { by: "region", a: { value: fx.mj.id }, b: { value: fx.tg.id } } },
          { id: "tx", type: "texts", questionKey: "q_comment" },
        ],
      }),
    });
    const run = await waitRun((await call(generate, { method: "POST", params: { id: created.body.data.id }, body: { format: "XLSX" } })).body.data.id);
    expect(run.status).toBe("SUCCESS");
    const file = await download(new (await import("next/server")).NextRequest("http://localhost/x"), { params: Promise.resolve({ id: run.id }) });
    const wb = await sheetOf(await file.arrayBuffer());
    const names = wb.worksheets.map((w) => w.name);
    expect(names).toEqual(expect.arrayContaining(["Responses over time", "Responses by region", "Responses by source", "Text answers"]));
    expect(names.some((n) => n.startsWith("Comparison"))).toBe(true);

    // Completed per day adds up to the summary's completed count.
    const summary = wb.getWorksheet("Summary")!;
    let completed: unknown;
    summary.eachRow((row) => {
      if (row.getCell(1).value === "Completed") completed = row.getCell(2).value;
    });
    expect(completed).toBeGreaterThan(0);
    const time = wb.getWorksheet("Responses over time")!;
    expect(time.lastRow!.getCell(2).value).toBe(completed);

    // Regions: shares of completed responses, adding up to 100 %.
    const regions = wb.getWorksheet("Responses by region")!;
    expect(regions.lastRow!.getCell(3).value).toBeCloseTo(1, 10);

    // Every comment, each with its own answer time in Somaliland time (not the time the file was made).
    const texts = wb.getWorksheet("Text answers")!;
    const answers = await db.answer.findMany({ where: { surveyId: fx.surveyId, questionKey: "q_comment", status: "ANSWERED" }, select: { answeredAt: true } });
    expect(texts.rowCount - 1).toBe(answers.length);
    const expected = new Set(answers.map((a) => a.answeredAt!.getTime() + 3 * 3_600_000));
    for (let i = 2; i <= texts.rowCount; i++) {
      const row = texts.getRow(i);
      expect(row.getCell(1).value).toBe("q_comment");
      expect(row.getCell(3).value).toBe("Internetka waa gaabis");
      expect(expected.has((row.getCell(6).value as Date).getTime())).toBe(true);
      expect(row.getCell(4).value).toBeTruthy(); // region
    }
  });

  it("results export: every question on one Excel sheet, logged", async () => {
    const res = await downloadOf(await call(resultsExport, { url: `/api/x?regionIds=${fx.mj.id}`, params: { id: fx.surveyId } }));
    expect(res.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.buffer as unknown as ExcelJS.Buffer);
    // Same numbers as the results screen for the same filter, with exact shares.
    const screen = (await call(questionsRoute, { url: `/api/x?regionIds=${fx.mj.id}`, params: { id: fx.surveyId } })).body.data as QuestionResult[];
    const network = screen.find((q) => q.key === "q_network")!;
    // All questions share one sheet: Q1 starts at the top, the others follow below.
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Confidential", "Summary", "Questions", "Form responses 1"]);
    const sheet = wb.getWorksheet("Questions")!;
    expect(sheet.getRow(3).getCell(2).value).toBe(network.answered);
    network.options!.forEach((o, i) => {
      const row = sheet.getRow(7 + i);
      expect(row.getCell(1).value).toBe(o.label);
      expect(row.getCell(2).value).toBe(o.count);
      expect(row.getCell(3).value).toBeCloseTo(o.count / network.answered, 12);
    });
    // Text questions list every answer (the screen shows only the latest few).
    const comments = await db.answer.count({ where: { surveyId: fx.surveyId, questionKey: "q_comment", status: "ANSWERED", response: { regionId: fx.mj.id } } });
    const titles: number[] = [];
    sheet.eachRow((row, n) => {
      if (/^\d+\. /.test(String(row.getCell(1).value ?? ""))) titles.push(n);
    });
    expect(titles).toHaveLength(screen.length);
    const commentAt = titles[screen.findIndex((q) => q.key === "q_comment")];
    expect(String(sheet.getRow(commentAt).getCell(1).value)).toMatch(/^3\. /);
    let listed = 0; // the answer rows after the block's header row (title, type, answered, skipped, blank, header)
    for (let n = commentAt + 6; n <= sheet.rowCount && sheet.getRow(n).getCell(1).value != null; n++) listed++;
    expect(listed).toBe(comments);
    // Every counted response's answers, one row each, questions as the highlighted header; the file opens there.
    const answers = wb.getWorksheet("Form responses 1")!;
    expect(answers.getRow(1).getCell(1).value).toBe("Timestamp");
    expect(answers.getRow(1).getCell(2).value).toBe("How do you rate the network?");
    expect((answers.getRow(1).getCell(1).fill as ExcelJS.FillPattern).fgColor?.argb).toBe("FF1D428A");
    expect(answers.rowCount - 1).toBe(network.answered);
    const labels = new Set(network.options!.map((o) => o.label));
    for (let n = 2; n <= answers.rowCount; n++) expect(labels.has(String(answers.getRow(n).getCell(2).value))).toBe(true);
    expect(wb.views[0]?.activeTab).toBe(3);
    // Phase 7 §9.2: a "Confidential" first sheet with the watermark.
    expect(wb.worksheets[0].name).toBe("Confidential");
    expect(String(wb.worksheets[0].getRow(1).getCell(1).value)).toMatch(/^Exported by /);
    const log = await lastLog({ action: "results_exported" });
    expect(log?.description).toMatch(/Exported results of SRV-\d{4}-\d{4} \(Excel, Maroodijeex\)/);
  });

  it("a scheduled report uses its owner's region scope and is sent once even when the cron runs twice at once", async () => {
    const owner = await makeUser("Admin");
    await db.user.update({ where: { id: owner.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.tg.id }] } } });
    await actAs(owner);
    const report = (await call(reportsRoute.POST, { method: "POST", body: reportBody() })).body.data;
    const recipient = await makeUser("Viewer");
    const created = await call(schedulesRoute.POST, {
      method: "POST",
      body: { reportId: report.id, frequency: "WEEKLY", dayOfWeek: 1, timeOfDay: "08:00", formats: ["XLSX"], recipientUserIds: [recipient.id], externalEmails: ["boss@telesom.net"] },
    });
    expect(created.status).toBe(201);
    expect((await lastLog({ action: "schedule_created" }))?.description).toBe("Scheduled “Network Satisfaction – November 2026” weekly on Monday at 08:00 for 2 recipients");
    const bad = await call(schedulesRoute.POST, { method: "POST", body: { reportId: report.id, frequency: "DAILY", timeOfDay: "08:00", formats: ["XLSX"], externalEmails: ["x@gmail.com"] } });
    expect(bad.status).toBe(422);

    const id = created.body.data.id;
    await db.reportSchedule.update({ where: { id }, data: { nextRunAt: new Date(Date.now() - 1000) } });
    // Schedules left by earlier runs (the test database is shared) must not run here.
    await db.reportSchedule.updateMany({ where: { id: { not: id }, isActive: true }, data: { isActive: false } });
    sent.length = 0;
    const [a, b] = await Promise.all([runReportCron(), runReportCron()]);
    expect(a.ran + b.ran).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toBe("Network Satisfaction – November 2026 (weekly report)");
    expect(sent[0].attachments).toBe(1);
    const s = await db.reportSchedule.findUniqueOrThrow({ where: { id } });
    expect(s.lockedAt).toBeNull();
    expect(s.nextRunAt.getTime()).toBeGreaterThan(Date.now());
    expect((await lastLog({ action: "schedule_sent" }))?.userName).toBe("System");

    // Owner sees only Togdheer: the file's region numbers are Togdheer only.
    const run = await db.reportRun.findFirstOrThrow({ where: { scheduleId: id }, orderBy: { createdAt: "desc" } });
    const file = await download(new (await import("next/server")).NextRequest("http://localhost/x"), { params: Promise.resolve({ id: run.id }) });
    const wb = await sheetOf(await file.arrayBuffer());
    expect(wb.getWorksheet("Summary")!.getRow(7).values).toEqual([undefined, "Completed", 250]);
  });

  it("a failed scheduled run is retried after 5 minutes", async () => {
    await actAs(await makeUser("Survey Manager"));
    const report = (await call(reportsRoute.POST, { method: "POST", body: reportBody() })).body.data;
    const me = await db.user.findFirstOrThrow({ where: { id: (await db.savedReport.findUniqueOrThrow({ where: { id: report.id } })).ownerId } });
    const sch = (await call(schedulesRoute.POST, { method: "POST", body: { reportId: report.id, frequency: "DAILY", timeOfDay: "08:00", formats: ["XLSX"], recipientUserIds: [me.id] } })).body.data;
    // Break the survey for the first run.
    const versionId = (await db.survey.findUniqueOrThrow({ where: { id: fx.surveyId } })).currentVersionId;
    await db.survey.update({ where: { id: fx.surveyId }, data: { currentVersionId: null } });
    const first = await call(runNow, { method: "POST", params: { id: sch.id } });
    expect(first.body.data).toMatchObject({ generated: 0, failed: 1 });
    expect((await lastLog({ action: "schedule_failed" }))?.description).toMatch(/failed/);
    await db.survey.update({ where: { id: fx.surveyId }, data: { currentVersionId: versionId } });

    const failed = await db.reportRun.findFirstOrThrow({ where: { scheduleId: sch.id } });
    expect(failed).toMatchObject({ status: "FAILED", attempts: 1 });
    expect(failed.nextAttemptAt!.getTime() - Date.now()).toBeGreaterThan(4 * 60_000);
    const result = await runReportCron(new Date(Date.now() + 6 * 60_000));
    expect(result.retried).toBeGreaterThanOrEqual(1);
    expect(await db.reportRun.findUniqueOrThrow({ where: { id: failed.id } })).toMatchObject({ status: "SUCCESS", attempts: 2 });
  });

  it("the cron endpoint needs CRON_SECRET and deletes expired files", async () => {
    expect((await call(cron, { method: "POST" })).status).toBe(401);
    const run = await db.reportRun.findFirstOrThrow({ where: { status: "SUCCESS", filePath: { not: null } } });
    await db.reportRun.update({ where: { id: run.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await call(cron, { method: "POST", headers: { authorization: "Bearer test-cron" } });
    expect(res.status).toBe(200);
    expect(res.body.expired).toBeGreaterThanOrEqual(1);
    expect((await db.reportRun.findUniqueOrThrow({ where: { id: run.id } })).filePath).toBeNull();
  });

  it("dashboard: counted responses in scope, with the previous period", async () => {
    const res = await call(overview, { url: "/api/x?range=last30" });
    expect(res.status).toBe(200);
    expect(res.body.data.completed).toBeGreaterThanOrEqual(500);
    const c = await call(charts, { url: "/api/x?range=last30" });
    expect(c.body.data.overTime.length).toBe(30);
    const scoped = await makeUser("Survey Manager");
    await db.user.update({ where: { id: scoped.id }, data: { regionScope: "SELECTED", regions: { create: [{ regionId: fx.tg.id }] } } });
    await actAs(scoped);
    const mine = await call(charts, { url: "/api/x?range=last30" });
    expect(mine.body.data.byRegion.every((r: { label: string }) => r.label === "Togdheer")).toBe(true);
  });

  it("backfill fills Answer.surveyId and selections, and is safe to run twice", async () => {
    const answer = await db.answer.findFirstOrThrow({ where: { surveyId: fx.surveyId, questionKey: "q_services" } });
    await db.answerSelection.deleteMany({ where: { answerId: answer.id } });
    await db.answer.update({ where: { id: answer.id }, data: { surveyId: null } });
    const first = await backfillAnalytics(db as never);
    expect(first.answersUpdated).toBeGreaterThanOrEqual(1);
    expect(first.selectionsCreated).toBeGreaterThanOrEqual(1);
    const fixed = await db.answer.findUniqueOrThrow({ where: { id: answer.id }, include: { selections: true } });
    expect(fixed.surveyId).toBe(fx.surveyId);
    expect(fixed.selections.map((s) => s.optionKey).sort()).toEqual([...(fixed.valueOptions as string[])].sort());
    expect(await backfillAnalytics(db as never)).toEqual({ answersUpdated: 0, selectionsCreated: 0 });
  });
});
