"use client";

import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { PencilIcon, PlayIcon, RefreshIcon, TrashBinIcon, VerticalDotsIcon, XIcon } from "@/icons";
import { useTranslations } from "next-intl";
import type { ScheduleRow } from "../types";

const head = "px-4 py-3 text-start text-xs font-medium whitespace-nowrap text-gray-500 first:ps-6 last:pe-6 dark:text-gray-400";
const cell = "px-4 py-3 text-gray-700 first:ps-6 last:pe-6 dark:text-gray-300";

interface SchedulesTabProps {
  rows: ScheduleRow[];
  me: string;
  isAdmin: boolean;
  canExport: boolean;
  running: string | null;
  onEdit: (s: ScheduleRow) => void;
  onToggle: (s: ScheduleRow) => void;
  onRunNow: (s: ScheduleRow) => void;
  onDelete: (s: ScheduleRow) => void;
}

export default function SchedulesTab({ rows, me, isAdmin, canExport, running, onEdit, onToggle, onRunNow, onDelete }: SchedulesTabProps) {
  const t = useTranslations("reports.ui");
  const td = useTranslations("reports.scheduleDialog");
  if (!rows.length) return <p className="px-6 py-16 text-center text-sm text-gray-500 dark:text-gray-400">{t("emptySchedules")}</p>;
  const when = (s: ScheduleRow) =>
    s.frequency === "DAILY" ? td("whenDaily", { time: s.timeOfDay }) : s.frequency === "WEEKLY" ? td("whenWeekly", { day: td(`days.${s.dayOfWeek ?? 1}`), time: s.timeOfDay }) : td("whenMonthly", { day: s.dayOfMonth ?? 1, time: s.timeOfDay });
  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      <Table className="text-sm">
        <TableHeader className="border-b border-gray-100 dark:border-gray-800">
          <TableRow>
            {["report", "frequency", "nextRun", "recipients", "lastResult", "status", "actions"].map((h) => (
              <TableCell key={h} isHeader className={head}>
                {h === "actions" ? <span className="sr-only">{t(`cols.${h}`)}</span> : t(`cols.${h}`)}
              </TableCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((s) => {
            const last = s.runs[0];
            const mine = s.ownerId === me || isAdmin;
            return (
              <TableRow key={s.id}>
                <TableCell className={cell}>
                  <p className="font-medium text-gray-800 dark:text-white/90">{s.report.title}</p>
                  <p className="text-xs text-gray-500">{s.owner.name}</p>
                </TableCell>
                <TableCell className={cell}>{when(s)}</TableCell>
                <TableCell className={cell}>{s.isActive ? <DateTime value={s.nextRunAt} /> : "—"}</TableCell>
                <TableCell className={cell}>{s.recipientUserIds.length + (s.externalEmails?.length ?? 0)}</TableCell>
                <TableCell className={cell}>
                  {last ? (
                    <Badge size="sm" color={last.status === "FAILED" ? "error" : last.status === "SUCCESS" ? "success" : "gray"}>
                      {t(`statuses.${last.status}`)}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className={cell}>
                  <Badge size="sm" color={s.isActive ? "success" : "gray"}>
                    {s.isActive ? t("active") : t("paused")}
                  </Badge>
                </TableCell>
                <TableCell className={cell}>
                  {canExport && mine && (
                    <div className="flex justify-end">
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={t("menu", { title: s.report.title })} />}>
                          <VerticalDotsIcon className="size-5" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-44">
                          <DropdownMenuItem onClick={() => onEdit(s)}>
                            <PencilIcon />
                            {t("edit")}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onToggle(s)}>
                            {s.isActive ? <XIcon /> : <RefreshIcon />}
                            {s.isActive ? t("pause") : t("resume")}
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={running === s.id} onClick={() => onRunNow(s)}>
                            <PlayIcon />
                            {t("runNow")}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => onDelete(s)}>
                            <TrashBinIcon />
                            {t("delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
