"use client";

import { useTranslations } from "next-intl";
import { DateTime, RelativeTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { SessionListMode, SessionRow } from "./types";

interface SessionTableProps {
  rows: SessionRow[];
  mode: SessionListMode;
  canEnd: boolean;
  busy: string | null;
  selected: string[];
  onSelect: (ids: string[]) => void;
  onEnd: (row: SessionRow) => void;
}

export default function SessionTable({ rows, mode, canEnd, busy, selected, onSelect, onEnd }: SessionTableProps) {
  const t = useTranslations("security.sessions");
  const multi = mode === "all" && canEnd;
  const cols = [...(mode === "all" ? ["user"] : []), "device", "ip", "signedIn", "lastActive"];
  return (
    <div className="relative overflow-x-auto custom-scrollbar">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {multi && <th className="w-10 py-2.5" />}
            {cols.map((c) => (
              <th key={c} className="px-3 py-2.5 text-start font-medium">
                {t(`cols.${c}`)}
              </th>
            ))}
            {canEnd && <th className="px-3 py-2.5" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {rows.map((r) => (
            <tr key={r.id}>
              {multi && (
                <td className="py-2.5">
                  <Checkbox aria-label={t("select", { device: r.device })} disabled={r.current} checked={selected.includes(r.id)} onCheckedChange={(on) => onSelect(on ? [...selected, r.id] : selected.filter((x) => x !== r.id))} />
                </td>
              )}
              {mode === "all" && (
                <td className="px-3 py-2.5">
                  <p className="font-medium text-gray-800 dark:text-white/90">{r.user.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{r.user.role}</p>
                </td>
              )}
              <td className="px-3 py-2.5 text-gray-800 dark:text-white/90">
                {r.device} {r.current && <Badge size="sm" color="success">{t("thisDevice")}</Badge>}
              </td>
              <td className="px-3 py-2.5 font-mono text-xs text-gray-600 dark:text-gray-400">{r.ipAddress ?? "—"}</td>
              <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400"><DateTime value={r.createdAt} /></td>
              <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400"><RelativeTime value={r.lastSeenAt} /></td>
              {canEnd && (
                <td className="px-3 py-2.5 text-end">
                  {!r.current && (
                    <Button size="xs" variant="outline" disabled={busy === r.id} onClick={() => onEnd(r)}>
                      {t("signOut")}
                    </Button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
