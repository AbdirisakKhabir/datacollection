"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { usePathname, useRouter } from "@/i18n/navigation";
import { api, toQuery } from "@/lib/api-client";
import { NOTIFICATION_TYPES } from "@/lib/notifications";
import { cn } from "@/utils";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import NotificationItem from "./notification-item";
import Preferences from "./preferences";
import type { NotificationRow } from "./types";

/** All notifications with filters, and the preferences tab (spec §6.3). */
export default function NotificationsPage() {
  const t = useTranslations("notifications");
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = params.get("tab") === "preferences" ? "preferences" : "list";
  const unread = params.get("unread") === "1";
  const type = params.get("type") ?? "";
  const page = Number(params.get("page") ?? 1) || 1;
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const query = toQuery({ unread: unread ? "1" : undefined, type: type || undefined, page, perPage: 20 });
  const { data } = useQuery({
    queryKey: ["notifications-page", query],
    queryFn: () => api<{ data: NotificationRow[]; meta: { page: number; lastPage: number; total: number } }>(`/api/notifications${query}`),
    placeholderData: keepPreviousData,
    enabled: tab === "list",
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["notifications-unread"] });
    void qc.invalidateQueries({ queryKey: ["notifications-latest"] });
    void qc.invalidateQueries({ queryKey: ["notifications-page"] });
  };
  const open = async (n: NotificationRow) => {
    if (n.readAt) return;
    await api("/api/notifications/read", { method: "POST", body: { ids: [n.id] } }).catch(() => undefined);
    refresh();
  };

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <nav className="mb-6 flex gap-1 border-b border-gray-200 dark:border-gray-800" role="tablist">
        {(["list", "preferences"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => set({ tab: k === "list" ? "" : k })} className={cn("-mb-px border-b-2 px-3 py-2.5 text-sm font-medium", tab === k ? "border-brand-500 text-brand-500" : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400")}>
            {t(`tabs.${k}`)}
          </button>
        ))}
      </nav>
      {tab === "preferences" ? (
        <Preferences />
      ) : (
        <ComponentCard bodyClassName="p-0 sm:p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800">
            <OptionSelect size="sm" className="w-auto min-w-56" value={type} onChange={(v) => set({ type: v })} options={NOTIFICATION_TYPES.map((x) => ({ value: x, label: t(`types.${x}`) }))} allLabel={t("allTypes")} ariaLabel={t("type")} />
            <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <Switch checked={unread} onCheckedChange={(v) => set({ unread: v ? "1" : "" })} />
              {t("unreadOnly")}
            </label>
            <Button
              variant="ghost"
              size="sm"
              className="ms-auto"
              onClick={async () => {
                await api("/api/notifications/read", { method: "POST", body: { all: true } });
                refresh();
              }}
            >
              {t("markAll")}
            </Button>
          </div>
          <div className="divide-y divide-gray-100 p-2 dark:divide-gray-800">
            {data?.data.length ? data.data.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} />) : <p className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">{t("empty")}</p>}
          </div>
          {data && data.meta.lastPage > 1 && (
            <div className="flex items-center justify-between border-t border-gray-100 px-6 py-3 text-sm dark:border-gray-800">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}>
                {t("previous")}
              </Button>
              <span className="text-gray-500">{t("pageOf", { page, total: data.meta.lastPage })}</span>
              <Button size="sm" variant="outline" disabled={page >= data.meta.lastPage} onClick={() => set({ page: String(page + 1) })}>
                {t("next")}
              </Button>
            </div>
          )}
        </ComponentCard>
      )}
    </>
  );
}
