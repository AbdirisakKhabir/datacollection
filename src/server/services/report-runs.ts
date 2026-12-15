import type { ReportFormat } from "@/generated/prisma/client";
import { logger } from "../logger";
import { assertExportsAllowed } from "../security/emergency";
import { watermarkText } from "../security/exports";
import { decryptBuffer, encryptBuffer } from "../security/crypto/keys";
import type { CurrentUser } from "../authorize";
import { scopeOf } from "../analytics/countable";
import { db } from "../db";
import { getSetting } from "../settings";
import { NotFoundError } from "../errors";
import { msg } from "../messages";
import { storage } from "../storage";
import { logActivity, type Actor } from "./activity-log";
import { buildReportData } from "./report-data";
import { renderExcel, renderPdf, reportFilename } from "./report-render";
import { XLSX_TYPE } from "./report-excel";
import { getReport, visibleWhere } from "./reports";

/** Generated report files (spec §9.5 Report history). */

export const retentionDays = () => getSetting("reports.retentionDays");
export const CONTENT_TYPE = { PDF: "application/pdf", XLSX: XLSX_TYPE } as const;

/** Builds one file for a run; the run's user (or schedule owner) decides the scope. */
export async function produceFile(reportId: string, format: ReportFormat, userId: string) {
  const [report, user] = await Promise.all([
    db.savedReport.findUniqueOrThrow({ where: { id: reportId } }),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, name: true, regionScope: true, regions: { select: { regionId: true } } } }),
  ]);
  // Phase 7 §9.2: the watermark names the person the file was made for.
  const watermark = await watermarkText(user);
  const buffer =
    format === "PDF"
      ? await renderPdf(report.id, user.id, report.title, watermark)
      : await renderExcel(
          // Excel holds every text answer (up to 20,000 per question); the PDF shows the latest 10.
          await buildReportData(scopeOf({ regionScope: user.regionScope, regionIds: user.regions.map((r) => r.regionId) }), report, user.name, new Date(), { textLimit: 20_000 }),
          watermark,
        );
  return { buffer, filename: reportFilename(report.title, format), title: report.title };
}

/** Runs a PENDING run: render, store, mark SUCCESS or FAILED. */
export async function executeRun(runId: string, userId: string) {
  const run = await db.reportRun.update({ where: { id: runId }, data: { status: "RUNNING", startedAt: new Date(), attempts: { increment: 1 } } });
  try {
    const file = await produceFile(run.reportId, run.format, userId);
    const key = `${run.reportId}/${run.id}.${run.format === "PDF" ? "pdf" : "xlsx"}`;
    // Report files are stored encrypted with the key ring (Phase 7 §5.4).
    await storage().put(key, encryptBuffer(file.buffer), CONTENT_TYPE[run.format]);
    const done = await db.reportRun.update({
      where: { id: runId },
      data: {
        status: "SUCCESS",
        filePath: key,
        fileSize: file.buffer.length,
        finishedAt: new Date(),
        error: null,
        nextAttemptAt: null,
        expiresAt: new Date(Date.now() + (await retentionDays()) * 86_400_000),
      },
    });
    return { run: done, file };
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await db.reportRun.update({ where: { id: runId }, data: { status: "FAILED", error, finishedAt: new Date() } });
    throw e;
  }
}

/** Manual "Download PDF / Excel": creates a run and processes it in the background. */
export async function generateReport(user: CurrentUser, reportId: string, format: ReportFormat) {
  const report = await getReport(user, reportId);
  const run = await db.reportRun.create({ data: { reportId, format, requestedById: user.id } });
  void executeRun(run.id, user.id)
    .then(async () => {
      const { notify } = await import("./notifications");
      await notify({
        type: "report_ready",
        userIds: [user.id],
        title: msg("notifications.messages.report_ready.title", { title: report.title }),
        body: msg("notifications.messages.report_ready.body", { format: format === "PDF" ? "PDF" : "Excel" }),
        link: "/reports?tab=history",
        dedupeKey: `report_ready:${run.id}`,
      });
      return logActivity(
        {
          action: "report_generated",
          module: "reports",
          subject: { type: "SavedReport", id: report.id, label: report.title },
          description: msg("activity.reports.report_generated", { title: report.title, format: format === "PDF" ? "PDF" : "Excel" }),
        },
        { actor: { id: user.id, name: user.name } as Actor },
      );
    })
    .catch((err) => logger.error({ err }, "report generation failed"));
  return run;
}

const runSelect = {
  id: true,
  reportId: true,
  scheduleId: true,
  format: true,
  status: true,
  attempts: true,
  fileSize: true,
  error: true,
  emailedTo: true,
  startedAt: true,
  finishedAt: true,
  expiresAt: true,
  createdAt: true,
  filePath: true,
  report: { select: { id: true, title: true, ownerId: true } },
  requestedBy: { select: { id: true, name: true } },
} as const;

function view(r: Awaited<ReturnType<typeof db.reportRun.findFirstOrThrow<{ select: typeof runSelect }>>>) {
  const { filePath, ...rest } = r;
  return { ...rest, available: Boolean(filePath) && r.status === "SUCCESS" };
}

export async function listRuns(user: CurrentUser, reportId?: string) {
  const rows = await db.reportRun.findMany({
    where: { report: visibleWhere(user), ...(reportId ? { reportId } : {}) },
    select: runSelect,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(view);
}

export async function getRun(user: CurrentUser, id: string) {
  const r = await db.reportRun.findFirst({ where: { id, report: visibleWhere(user) }, select: runSelect });
  if (!r) throw new NotFoundError(msg("api.reportRunNotFound"));
  return view(r);
}

export async function downloadRun(user: CurrentUser, id: string) {
  const r = await db.reportRun.findFirst({ where: { id, report: visibleWhere(user) }, select: { ...runSelect } });
  if (!r || !r.filePath || r.status !== "SUCCESS") throw new NotFoundError(msg("api.reportRunNotFound"));
  await assertExportsAllowed();
  const stored = await storage().get(r.filePath);
  if (!stored) throw new NotFoundError(msg("api.reportFileGone"));
  const buffer = decryptBuffer(stored);
  return { buffer, filename: reportFilename(r.report.title, r.format), contentType: CONTENT_TYPE[r.format] };
}
