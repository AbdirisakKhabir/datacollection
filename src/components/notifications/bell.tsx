"use client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Link } from "@/i18n/navigation";
import { BellIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import NotificationItem from "./notification-item";
import type { NotificationRow } from "./types";

/** Top-bar bell: unread count (checked every 60 s) and the latest 10. */
export default function NotificationBell() {
  const t = useTranslations("notifications");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const count = useQuery({
    queryKey: ["notifications-unread"],
    queryFn: () => api<{ data: { count: number } }>("/api/notifications/unread-count").then((r) => r.data.count),
    refetchInterval: 60_000,
  });
  const latest = useQuery({
    queryKey: ["notifications-latest"],
    queryFn: () => api<{ data: NotificationRow[] }>("/api/notifications?perPage=10").then((r) => r.data),
    enabled: open,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["notifications-unread"] });
    void qc.invalidateQueries({ queryKey: ["notifications-latest"] });
    void qc.invalidateQueries({ queryKey: ["notifications-page"] });
  };
  const markAll = async () => {
    await api("/api/notifications/read", { method: "POST", body: { all: true } });
    refresh();
  };
  const openOne = async (n: NotificationRow) => {
    setOpen(false);
    if (!n.readAt) {
      await api("/api/notifications/read", { method: "POST", body: { ids: [n.id] } }).catch(() => undefined);
      refresh();
    }
  };
  const unread = count.data ?? 0;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        aria-label={unread ? t("bellUnread", { count: unread }) : t("bell")}
        className="relative flex size-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
      >
        <BellIcon className="size-5" />
        {unread > 0 && (
          <span data-testid="notification-count" className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={12} className="w-90 max-w-[calc(100vw-2rem)] p-2">
        <div className="flex items-center justify-between px-3 py-2">
          <p className="text-sm font-semibold text-gray-800 dark:text-white/90">{t("title")}</p>
          {unread > 0 && (
            <button type="button" onClick={markAll} className="text-xs font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">
              {t("markAll")}
            </button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto custom-scrollbar">
          {latest.data?.length ? latest.data.map((n) => <NotificationItem key={n.id} n={n} onOpen={openOne} compact />) : <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">{latest.isLoading ? t("loading") : t("empty")}</p>}
        </div>
        <div className="mt-1 border-t border-gray-100 pt-2 dark:border-gray-800">
          <Link href="/notifications" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-center text-sm font-medium text-brand-500 hover:bg-gray-50 dark:text-brand-400 dark:hover:bg-white/5">
            {t("viewAll")}
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
