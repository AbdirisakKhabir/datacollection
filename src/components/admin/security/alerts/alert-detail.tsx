"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { SEVERITY_COLOR, STATUS_COLOR, type AlertRow } from "./types";

interface AlertDetailProps {
  alert: AlertRow | null;
  canUpdate: boolean;
  busy: boolean;
  onClose: () => void;
  onUpdate: (input: { status?: AlertRow["status"]; note?: string }) => Promise<boolean>;
}

const NEXT: Record<AlertRow["status"], AlertRow["status"][]> = {
  OPEN: ["INVESTIGATING", "RESOLVED", "FALSE_ALARM"],
  INVESTIGATING: ["RESOLVED", "FALSE_ALARM"],
  RESOLVED: ["OPEN"],
  FALSE_ALARM: ["OPEN"],
};

/** One alert: what happened, who and from where, notes, and the status buttons. */
export default function AlertDetail({ alert, canUpdate, busy, onClose, onUpdate }: AlertDetailProps) {
  const t = useTranslations("security.center.alerts");
  const ts = useTranslations("security");
  const [note, setNote] = useState("");
  return (
    <Sheet open={Boolean(alert)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {alert && (
          <>
            <SheetHeader>
              <SheetTitle>{alert.title}</SheetTitle>
              <SheetDescription>
                <span className="font-mono">{alert.code}</span> · <DateTime value={alert.createdAt} />
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-1">
              <div className="flex flex-wrap gap-2">
                <Badge size="sm" color={SEVERITY_COLOR[alert.severity]}>{ts(`severity.${alert.severity}`)}</Badge>
                <Badge size="sm" color={STATUS_COLOR[alert.status]}>{ts(`alerts.statuses.${alert.status}`)}</Badge>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-sm">
                <dt className="text-gray-500 dark:text-gray-400">{t("user")}</dt>
                <dd className="col-span-2">{alert.userId ? <Link href={`/admin/users/${alert.userId}`} className="text-brand-500 hover:text-brand-600 dark:text-brand-400">{alert.userName ?? alert.userId}</Link> : "—"}</dd>
                <dt className="text-gray-500 dark:text-gray-400">{t("ip")}</dt>
                <dd className="col-span-2 font-mono text-xs">{alert.ipAddress ?? "—"}</dd>
                <dt className="text-gray-500 dark:text-gray-400">{t("handledBy")}</dt>
                <dd className="col-span-2">{alert.handledBy ?? "—"}</dd>
              </dl>
              <div>
                <p className="mb-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">{t("details")}</p>
                <pre className="relative overflow-x-auto rounded-lg bg-gray-50 p-3 text-xs text-gray-700 custom-scrollbar dark:bg-white/5 dark:text-gray-300">{JSON.stringify(alert.details, null, 2)}</pre>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">{t("notes")}</p>
                {alert.notes?.length ? (
                  <ul className="space-y-2">
                    {alert.notes.map((n, i) => (
                      <li key={i} className="rounded-lg border border-gray-100 p-2.5 text-sm dark:border-gray-800">
                        <p className="text-gray-800 dark:text-white/90">{n.text}</p>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{n.by} · <DateTime value={n.at} /></p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500 dark:text-gray-400">{t("noNotes")}</p>
                )}
              </div>
              {canUpdate && (
                <div className="space-y-3">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} placeholder={t("notePlaceholder")} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={busy || !note.trim()} onClick={async () => (await onUpdate({ note: note.trim() })) && setNote("")}>
                      {t("addNote")}
                    </Button>
                    {NEXT[alert.status].map((s) => (
                      <Button key={s} size="sm" variant={s === "OPEN" ? "outline" : "default"} disabled={busy} onClick={async () => (await onUpdate({ status: s, ...(note.trim() ? { note: note.trim() } : {}) })) && setNote("")}>
                        {t(`set.${s}`)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
