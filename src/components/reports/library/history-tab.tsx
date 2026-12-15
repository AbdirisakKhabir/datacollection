"use client";

import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { DownloadIcon } from "@/icons";
import { useFormatter, useTranslations } from "next-intl";
import type { RunRow } from "../types";

const STATUS = { PENDING: "gray", RUNNING: "info", SUCCESS: "success", FAILED: "error" } as const;
const head = "px-4 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 first:ps-6 last:pe-6 dark:text-gray-400";
const cell = "px-4 py-3 text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300";

export default function HistoryTab({ rows, canExport, emailConfigured, onDownload }: { rows: RunRow[]; canExport: boolean; emailConfigured: boolean; onDownload: (r: RunRow) => void }) {
  const t = useTranslations("reports.ui");
  const format = useFormatter();
  if (!rows.length) return <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t("emptyHistory")}</p>;
  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      {!emailConfigured && <p className="border-b border-gray-100 bg-amber-50 px-6 py-2.5 text-sm text-amber-800 dark:border-gray-800 dark:bg-amber-500/10 dark:text-amber-300">{t("noSmtp")}</p>}
      <Table className="text-sm">
        <TableHeader className="border-b border-gray-100 dark:border-gray-800">
          <TableRow>
            {["report", "format", "generatedAt", "by", "size", "status", "download"].map((h) => (
              <TableCell key={h} isHeader className={head}>
                {t(`cols.${h}`)}
              </TableCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell className={cell}>{r.report.title}</TableCell>
              <TableCell className={cell}>{r.format === "PDF" ? "PDF" : "Excel"}</TableCell>
              <TableCell className={cell}>
                <DateTime value={r.createdAt} />
              </TableCell>
              <TableCell className={cell}>{r.scheduleId ? t("bySchedule") : (r.requestedBy?.name ?? "—")}</TableCell>
              <TableCell className={cell}>{r.fileSize ? `${format.number(Math.max(1, Math.round(r.fileSize / 1024)))} KB` : "—"}</TableCell>
              <TableCell className={cell}>
                <Badge size="sm" color={STATUS[r.status]}>
                  {t(`statuses.${r.status}`)}
                </Badge>
                {r.status === "FAILED" && r.error && <p className="mt-1 max-w-64 truncate text-xs text-red-600" title={r.error}>{r.error}</p>}
                {r.emailedTo && <p className="mt-1 text-xs text-gray-500">{t("emailedTo", { count: r.emailedTo.length })}</p>}
              </TableCell>
              <TableCell className={cell}>
                {canExport && r.available ? (
                  <Button size="sm" variant="outline" onClick={() => onDownload(r)}>
                    <DownloadIcon className="size-4" />
                    {t("download")}
                  </Button>
                ) : r.status === "SUCCESS" ? (
                  <span className="text-xs text-gray-400">{t("expired")}</span>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
