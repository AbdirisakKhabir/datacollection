import type { PrimaryAnalysisQuery } from "@/lib/validation/analytics";
import { exportGate } from "../security/exports";
import type { CurrentUser } from "../authorize";
import { scopeOf } from "../analytics/countable";
import { primaryAnalysis, type PrimaryAnalysis } from "../analytics/primary";
import { db } from "../db";
import { localStamp, rangeDays } from "../analytics/dates";
import { msg } from "../messages";
import { logActivity } from "./activity-log";
import { header, newWorkbook, sheetName, workbookBuffer } from "./report-excel";
import { surveyScopeWhere } from "./surveys";

/**
 * Primary analysis report (Reports › Primary analysis): everything collected,
 * across the surveys in the user's region scope.
 */

export function getPrimaryAnalysis(user: CurrentUser, q: PrimaryAnalysisQuery) {
  return primaryAnalysis(scopeOf(user), q);
}

/** Filter choices: surveys that were ever published, categories, regions and field agents in scope. */
export async function primaryAnalysisOptions(user: CurrentUser) {
  const [surveys, categories, regions, agents] = await Promise.all([
    db.survey.findMany({ where: { AND: [surveyScopeWhere(user), { wasEverPublished: true }] }, select: { id: true, code: true, title: true }, orderBy: { createdAt: "desc" }, take: 500 }),
    db.surveyCategory.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.region.findMany({ where: { isActive: true, type: "REGION", ...(user.regionScope === "ALL" ? {} : { id: { in: user.regionIds } }) }, select: { id: true, name: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.user.findMany({ where: { responsesCollected: { some: { deletedAt: null, survey: surveyScopeWhere(user) } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return { surveys: surveys.map((s) => ({ id: s.id, name: `${s.code} ${s.title}` })), categories, regions, agents };
}

const pct = (v: number | null) => (v == null ? null : v / 100);
/** Exact share for Excel (the screen rounds to one decimal). */
const ratio = (n: number, base: number) => (base ? n / base : null);

/** Excel: summary, over time, surveys, regions, channels, agents. Logged. */
export async function exportPrimaryAnalysis(user: CurrentUser, q: PrimaryAnalysisQuery, reason?: string | null) {
  const { watermark } = await exportGate(user, { kind: "primary", rows: 0, reason: reason ?? null });
  const data: PrimaryAnalysis = await getPrimaryAnalysis(user, q);
  const t = (k: string) => msg(`analysisReports.primary.${k}`);
  const wb = newWorkbook(watermark);
  // Local (Somaliland) days: the range starts at local midnight, which is 21:00 UTC the day before.
  const period = rangeDays({ from: data.range.from ? new Date(data.range.from) : null, to: data.range.to ? new Date(data.range.to) : null });

  const sum = wb.addWorksheet(sheetName(wb, t("excel.summary")));
  sum.columns = [{ width: 34 }, { width: 18 }];
  sum.addRow([t("title")]).font = { bold: true, size: 14 };
  sum.addRow([t("excel.period"), period]);
  sum.addRow([t("excel.generated"), localStamp(new Date())]);
  sum.addRow([]);
  header(sum, sum.addRow([t("excel.measure"), t("excel.value")]));
  const k = data.kpis;
  const rows: [string, number | null, string?][] = [
    [t("kpis.collected"), k.collected],
    [t("kpis.completed"), k.completed],
    [t("kpis.completionRate"), pct(k.completionRate), "0.0%"],
    [t("kpis.inProgress"), k.inProgress],
    [t("kpis.abandoned"), k.abandoned],
    [t("kpis.refused"), k.refused],
    [t("kpis.flagged"), k.flagged],
    [t("kpis.rejected"), k.rejected],
    [t("kpis.medianSeconds"), k.medianSeconds],
    [t("kpis.surveys"), k.surveys],
    [t("kpis.agents"), k.agents],
  ];
  for (const [label, value, fmt] of rows) {
    const r = sum.addRow([label, value]);
    if (fmt) r.getCell(2).numFmt = fmt;
  }

  const sheet = (name: string, cols: { h: string; w: number; fmt?: string }[], values: (string | number | null)[][]) => {
    const ws = wb.addWorksheet(sheetName(wb, name));
    ws.columns = cols.map((c) => ({ width: c.w }));
    header(ws, ws.addRow(cols.map((c) => c.h)));
    for (const v of values) {
      const r = ws.addRow(v);
      cols.forEach((c, i) => c.fmt && (r.getCell(i + 1).numFmt = c.fmt));
    }
  };
  sheet(t("charts.overTime"), [{ h: t("cols.date"), w: 14 }, { h: t("cols.completed"), w: 14 }], data.overTime.map((p) => [p.label, p.count]));
  sheet(
    t("tables.surveys"),
    [{ h: t("cols.code"), w: 16 }, { h: t("cols.survey"), w: 40 }, { h: t("cols.collected"), w: 12 }, { h: t("cols.completed"), w: 12 }, { h: t("cols.completionRate"), w: 14, fmt: "0.0%" }, { h: t("cols.flagged"), w: 10 }, { h: t("cols.avgSeconds"), w: 14 }],
    data.bySurvey.map((s) => [s.code, s.title, s.collected, s.completed, ratio(s.completed, s.collected), s.flagged, s.avgSeconds]),
  );
  sheet(t("tables.regions"), [{ h: t("cols.region"), w: 24 }, { h: t("cols.completed"), w: 12 }, { h: t("cols.share"), w: 10, fmt: "0.0%" }], data.byRegion.map((r) => [r.region ?? t("noRegion"), r.count, ratio(r.count, k.completed)]));
  sheet(t("tables.channels"), [{ h: t("cols.channel"), w: 18 }, { h: t("cols.completed"), w: 12 }, { h: t("cols.share"), w: 10, fmt: "0.0%" }], data.byChannel.map((c) => [msg(`responses.channels.${c.channel}`), c.count, ratio(c.count, k.completed)]));
  if (data.byAgent.length) {
    sheet(t("tables.agents"), [{ h: t("cols.agent"), w: 26 }, { h: t("cols.completed"), w: 12 }, { h: t("cols.refused"), w: 10 }, { h: t("cols.flagged"), w: 10 }, { h: t("cols.avgSeconds"), w: 14 }], data.byAgent.map((a) => [a.name, a.completed, a.refused, a.flagged, a.avgSeconds]));
  }

  await logActivity(
    { action: "analysis_exported", module: "reports", subject: null, description: msg("activity.reports.analysis_exported", { period }), changes: { filters: JSON.parse(JSON.stringify(q)) } },
    { actor: { id: user.id, name: user.name } },
  );
  return { buffer: await workbookBuffer(wb), filename: `Primary analysis ${period}.xlsx` };
}

/** Surveys with results (published at least once) for the Survey report picker. */
export async function reportSurveys(user: CurrentUser) {
  const rows = await db.survey.findMany({
    where: { AND: [surveyScopeWhere(user), { wasEverPublished: true, currentVersionId: { not: null } }] },
    select: { id: true, code: true, title: true, status: true, category: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows.map((s) => ({ id: s.id, code: s.code, title: s.title, status: s.status, category: s.category?.name ?? null }));
}
