"use client";

import { RelativeTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { CopyIcon, DownloadIcon, PencilIcon, TimeIcon, TrashBinIcon, VerticalDotsIcon } from "@/icons";
import { useTranslations } from "next-intl";
import type { ReportRow } from "../types";

interface SavedTabProps {
  rows: ReportRow[];
  me: string;
  isAdmin: boolean;
  canExport: boolean;
  busy: { id: string; format: string } | null;
  onDuplicate: (r: ReportRow) => void;
  onDownload: (r: ReportRow, format: "PDF" | "XLSX") => void;
  onSchedule: (r: ReportRow) => void;
  onDelete: (r: ReportRow) => void;
}

const head = "px-4 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 first:ps-6 last:pe-6 dark:text-gray-400";
const cell = "px-4 py-3 text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300";

export default function SavedTab({ rows, me, isAdmin, canExport, busy, onDuplicate, onDownload, onSchedule, onDelete }: SavedTabProps) {
  const t = useTranslations("reports.ui");
  const tf = useTranslations("reports.frequency");
  if (!rows.length) return <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t("emptySaved")}</p>;
  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      <Table className="text-sm">
        <TableHeader className="border-b border-gray-100 dark:border-gray-800">
          <TableRow>
            {["title", "survey", "lastGenerated", "schedule", "owner", "actions"].map((h) => (
              <TableCell key={h} isHeader className={head}>
                {h === "actions" ? <span className="sr-only">{t(`cols.${h}`)}</span> : t(`cols.${h}`)}
              </TableCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((r) => {
            const mine = r.ownerId === me || isAdmin;
            const schedule = r.schedules[0];
            return (
              <TableRow key={r.id} className="hover:bg-gray-50 dark:hover:bg-white/2">
                <TableCell className={cell}>
                  <Link href={`/reports/${r.id}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">
                    {r.title}
                  </Link>
                  {r.isShared && (
                    <Badge size="sm" color="light" className="ms-2">
                      {t("shared")}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className={cell}>
                  <span className="text-gray-500">{r.survey.code}</span> {r.survey.title}
                </TableCell>
                <TableCell className={cell}>{r.runs[0] ? <RelativeTime value={r.runs[0].createdAt} /> : "—"}</TableCell>
                <TableCell className={cell}>{schedule ? `${tf(schedule.frequency)}${schedule.isActive ? "" : ` (${t("paused")})`}` : "—"}</TableCell>
                <TableCell className={cell}>{r.owner.name}</TableCell>
                <TableCell className={cell}>
                  <div className="flex justify-end gap-1">
                    {canExport && (
                      <>
                        <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => onDownload(r, "PDF")}>
                          {busy?.id === r.id && busy.format === "PDF" ? <Spinner className="size-4" /> : <DownloadIcon className="size-4" />}
                          PDF
                        </Button>
                        <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => onDownload(r, "XLSX")}>
                          {busy?.id === r.id && busy.format === "XLSX" ? <Spinner className="size-4" /> : <DownloadIcon className="size-4" />}
                          Excel
                        </Button>
                      </>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { title: r.title })} />}>
                        <VerticalDotsIcon className="size-5" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-44">
                        <DropdownMenuItem render={<Link href={`/reports/${r.id}`} />}>
                          <PencilIcon />
                          {t("open")}
                        </DropdownMenuItem>
                        {canExport && (
                          <>
                            <DropdownMenuItem onClick={() => onDuplicate(r)}>
                              <CopyIcon />
                              {t("duplicate")}
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onSchedule(r)}>
                              <TimeIcon />
                              {t("schedule")}
                            </DropdownMenuItem>
                          </>
                        )}
                        {canExport && mine && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => onDelete(r)}>
                              <TrashBinIcon />
                              {t("delete")}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
