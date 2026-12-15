"use client";

import { DateTime } from "@/components/common/date-time";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTranslations } from "next-intl";
import ActionLabel from "./action-label";
import ModuleBadge from "./module-badge";
import type { ActivityLogEntry } from "./types";

interface Row {
  field: string;
  before: unknown;
  after: unknown;
}

function isOldNew(v: unknown): v is { old: unknown; new: unknown } {
  return Boolean(v) && typeof v === "object" && "old" in (v as object) && "new" in (v as object);
}

/** Builds Field · Before · After rows from the stored `changes`. */
function changeRows(changes: unknown, labels: { added: string; removed: string }): Row[] {
  if (!changes || typeof changes !== "object") return [];
  const rows: Row[] = [];
  for (const [field, value] of Object.entries(changes as Record<string, unknown>)) {
    if (isOldNew(value)) rows.push({ field, before: value.old, after: value.new });
    else if (field === "added") rows.push({ field: labels.added, before: null, after: value });
    else if (field === "removed") rows.push({ field: labels.removed, before: value, after: null });
    else rows.push({ field, before: null, after: value });
  }
  return rows;
}

function Value({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return <span className="text-gray-400">—</span>;
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-gray-400">—</span>;
    return (
      <ul className="space-y-0.5">
        {value.map((v, i) => (
          <li key={i} className="font-mono text-xs">{String(v)}</li>
        ))}
      </ul>
    );
  }
  if (typeof value === "object") return <code className="text-xs break-all">{JSON.stringify(value)}</code>;
  return <span className="break-words">{String(value)}</span>;
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-2">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="col-span-2 text-gray-800 dark:text-white/90">{children}</dd>
    </div>
  );
}

export default function LogDetailSheet({ entry, onClose }: { entry: ActivityLogEntry | null; onClose: () => void }) {
  const t = useTranslations("activityLog.detail");
  const rows = entry ? changeRows(entry.changes, { added: t("added"), removed: t("removed") }) : [];

  return (
    <Sheet open={Boolean(entry)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
        </SheetHeader>
        {entry && (
          <div className="space-y-6 text-sm">
            <p className="text-base text-gray-800 dark:text-white/90">{entry.description}</p>
            <dl className="divide-y divide-gray-100 dark:divide-gray-800">
              <Item label={t("when")}>
                <DateTime value={entry.createdAt} options={{ dateStyle: "full", timeStyle: "medium" }} />
              </Item>
              <Item label={t("who")}>{entry.userName || t("system")}</Item>
              <Item label={t("module")}>
                <ModuleBadge module={entry.module} />
              </Item>
              <Item label={t("action")}>
                <ActionLabel action={entry.action} />
              </Item>
              {entry.subjectLabel && (
                <Item label={t("subject")}>
                  {entry.subjectType ? `${entry.subjectType}: ` : ""}
                  {entry.subjectLabel}
                </Item>
              )}
              <Item label={t("ip")}>
                <span className="font-mono">{entry.ipAddress ?? "—"}</span>
              </Item>
              <Item label={t("userAgent")}>
                <span className="text-xs break-words">{entry.userAgent ?? "—"}</span>
              </Item>
            </dl>

            <section>
              <h3 className="mb-2 font-medium text-gray-800 dark:text-white/90">{t("changes")}</h3>
              {rows.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400">{t("noChanges")}</p>
              ) : (
                <div className="relative overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                  <table className="w-full text-start text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500 dark:bg-white/3 dark:text-gray-400">
                      <tr>
                        <th className="px-3 py-2 text-start font-medium">{t("field")}</th>
                        <th className="px-3 py-2 text-start font-medium">{t("before")}</th>
                        <th className="px-3 py-2 text-start font-medium">{t("after")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {rows.map((r) => (
                        <tr key={r.field} className="align-top">
                          <td className="px-3 py-2 font-medium text-gray-700 dark:text-gray-300">{r.field}</td>
                          <td className="px-3 py-2 text-red-600 dark:text-red-400">
                            <Value value={r.before} />
                          </td>
                          <td className="px-3 py-2 text-green-700 dark:text-green-400">
                            <Value value={r.after} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
