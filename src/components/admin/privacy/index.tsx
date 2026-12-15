"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { ResponseStatusBadge } from "@/components/responses/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { Link } from "@/i18n/navigation";
import { ApiError, api, toQuery } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface Found {
  phone: string;
  responses: { id: string; ref: string; survey: { code: string; title: string }; status: "COMPLETED" | "IN_PROGRESS" | "ABANDONED" | "SCREENED_OUT"; channel: string; startedAt: string; answers: number; deleted: boolean }[];
}

/** Administration › Privacy: find and erase a respondent's data; retention summary (spec §7.2). */
export default function PrivacyPage({ retention }: { retention: { phoneMonths: number; partialMonths: number; notificationDays: number } }) {
  const t = useTranslations("privacy");
  const tr = useTranslations("responses");
  const toast = useToast();
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ data: Found }>(`/api/privacy/search${toQuery({ phone })}`);
      setFound(res.data);
      setSelected(res.data.responses.filter((r) => !r.deleted).map((r) => r.id));
    } catch (err) {
      setFound(null);
      setError(err instanceof ApiError ? (Object.values(err.errors)[0]?.[0] ?? err.message) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const erase = async () => {
    setBusy(true);
    try {
      const res = await api<{ data: { erased: number } }>("/api/privacy/erase", { method: "POST", body: { responseIds: selected, reason, confirm: typed } });
      toast.success(t("erased", { count: res.data.erased }));
      setDialog(false);
      setReason("");
      setTyped("");
      await search();
    } catch (err) {
      toast.error(err instanceof ApiError ? (Object.values(err.errors)[0]?.[0] ?? err.message) : String(err));
    } finally {
      setBusy(false);
    }
  };

  const months = (m: number) => (m === 0 ? t("never") : t("months", { count: m }));

  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <div className="space-y-6">
        <ComponentCard title={t("findTitle")} desc={t("findHelp")}>
          <form onSubmit={search} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gray-700 dark:text-gray-300">{t("phone")}</span>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="063 4 000 123" className="w-64" inputMode="tel" />
            </label>
            <Button type="submit" disabled={busy || !phone.trim()}>
              {t("search")}
            </Button>
          </form>
          {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
          {found && (
            <div className="mt-6 space-y-4">
              <p className="text-sm text-gray-700 dark:text-gray-300">{t("foundCount", { count: found.responses.length, phone: found.phone })}</p>
              {found.responses.length > 0 && (
                <div className="relative overflow-x-auto custom-scrollbar">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                        <th className="w-10 py-2.5" />
                        {["response", "survey", "status", "channel", "date", "answers"].map((c) => (
                          <th key={c} className="px-3 py-2.5 text-start font-medium">
                            {t(`cols.${c}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {found.responses.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5">
                            <Checkbox aria-label={t("select", { ref: r.ref })} disabled={r.deleted} checked={selected.includes(r.id)} onCheckedChange={(on) => setSelected((s) => (on ? [...s, r.id] : s.filter((x) => x !== r.id)))} />
                          </td>
                          <td className="px-3 py-2.5 font-mono">{r.deleted ? r.ref : <Link href={`/responses/${r.id}`} className="text-brand-500 hover:text-brand-600">{r.ref}</Link>}</td>
                          <td className="px-3 py-2.5">
                            <span className="font-mono text-xs">{r.survey.code}</span> {r.survey.title}
                          </td>
                          <td className="px-3 py-2.5">{r.deleted ? <Badge size="sm" color="gray">{t("deleted")}</Badge> : <ResponseStatusBadge status={r.status} />}</td>
                          <td className="px-3 py-2.5">{tr(`channels.${r.channel}`)}</td>
                          <td className="px-3 py-2.5"><DateTime value={r.startedAt} /></td>
                          <td className="px-3 py-2.5">{r.answers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {selected.length > 0 && (
                <Button variant="destructive" onClick={() => setDialog(true)}>
                  {t("eraseSelected", { count: selected.length })}
                </Button>
              )}
            </div>
          )}
          <p className="mt-6 text-xs text-gray-500 dark:text-gray-400">{t("ipNote")}</p>
        </ComponentCard>

        <ComponentCard title={t("retentionTitle")} desc={t("retentionHelp")}>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-gray-500 dark:text-gray-400">{t("phonesAfter")}</dt>
              <dd className="font-medium text-gray-800 dark:text-white/90">{months(retention.phoneMonths)}</dd>
            </div>
            <div>
              <dt className="text-gray-500 dark:text-gray-400">{t("partialsAfter")}</dt>
              <dd className="font-medium text-gray-800 dark:text-white/90">{months(retention.partialMonths)}</dd>
            </div>
            <div>
              <dt className="text-gray-500 dark:text-gray-400">{t("notificationsAfter")}</dt>
              <dd className="font-medium text-gray-800 dark:text-white/90">{t("days", { count: retention.notificationDays })}</dd>
            </div>
          </dl>
          <Link href="/admin/settings/retention" className="mt-4 inline-block text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">
            {t("changeRetention")}
          </Link>
        </ComponentCard>
      </div>

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("eraseTitle", { count: selected.length })}</DialogTitle>
            <DialogDescription>{t("eraseBody")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gray-700 dark:text-gray-300">{t("reason")}</span>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} maxLength={200} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="font-medium text-gray-700 dark:text-gray-300">{t("typeDelete")}</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="font-mono" autoComplete="off" />
            </label>
          </div>
          <DialogFooter className="mx-0 mb-0 p-0">
            <Button variant="outline" onClick={() => setDialog(false)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" disabled={busy || typed !== "DELETE" || reason.trim().length < 3} onClick={erase}>
              {t("erase")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
