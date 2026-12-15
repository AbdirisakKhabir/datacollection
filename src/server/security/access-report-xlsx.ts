import { msg } from "../messages";
import { header, newWorkbook, workbookBuffer } from "../services/report-excel";
import type { accessReport } from "./access-reviews";
import { safeXlsxRow } from "./spreadsheet-safe";

type Report = Awaited<ReturnType<typeof accessReport>>;
const t = (k: string) => msg(`security.access.report.${k}`);

export async function accessReportWorkbook(report: Report, watermark: string) {
  const wb = newWorkbook(watermark);
  const ws = wb.addWorksheet(t(`views.${report.view}`).slice(0, 31));
  if (report.view === "user") {
    ws.columns = [{ width: 26 }, { width: 30 }, { width: 18 }, { width: 10 }, { width: 24 }, { width: 18 }, { width: 18 }, { width: 80 }];
    header(ws, ws.addRow([t("name"), t("email"), t("role"), t("status"), t("regions"), t("lastLogin"), t("accessChanged"), t("permissions")]));
    for (const r of report.rows) ws.addRow(safeXlsxRow([r.name, r.email, r.role, r.status, r.regions.join(", "), r.lastLoginAt ?? "", r.accessChangedAt ?? "", r.permissions.join(", ")]));
  } else if (report.view === "permission") {
    ws.columns = [{ width: 24 }, { width: 8 }, { width: 100 }];
    header(ws, ws.addRow([t("permission"), t("count"), t("users")]));
    for (const r of report.rows) ws.addRow(safeXlsxRow([r.permission, r.users.length, r.users.map((u) => `${u.name} (${u.role})`).join(", ")]));
  } else {
    ws.columns = [{ width: 18 }, { width: 22 }, { width: 10 }, { width: 18 }, { width: 24 }, { width: 80 }];
    header(ws, ws.addRow([t("date"), t("by"), t("module"), t("action"), t("subject"), t("description")]));
    for (const r of report.rows) ws.addRow(safeXlsxRow([r.createdAt, r.userName, r.module, r.action, r.subjectLabel ?? "", r.description]));
  }
  return workbookBuffer(wb);
}
