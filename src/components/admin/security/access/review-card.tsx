"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError, api } from "@/lib/api-client";

interface ReviewSummary {
  id: string;
  name: string;
  startedAt: string;
  dueAt: string;
  completedAt: string | null;
  total: number;
  decided: number;
  kept: number;
  changed: number;
  deactivated: number;
}
interface ReviewItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  status: string;
  role: string;
  regions: string[];
  lastLoginAt: string | null;
  decision: "KEEP" | "CHANGE" | "DEACTIVATE" | null;
  decidedBy: string | null;
}
interface Review {
  id: string;
  name: string;
  dueAt: string;
  completedAt: string | null;
  overdue: boolean;
  items: ReviewItem[];
}

const DECISION_COLOR = { KEEP: "success", CHANGE: "warning", DEACTIVATE: "error" } as const;

/** Access reviews (Phase 7 §4.1): start, decide Keep / Change / Deactivate per user, complete, PDF. */
export default function ReviewCard({ canUpdate, meId }: { canUpdate: boolean; meId: string }) {
  const t = useTranslations("security.center.access");
  const td = useTranslations("security.access.decisions");
  const toast = useToast();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { data: reviews = [] } = useQuery({ queryKey: ["access-reviews"], queryFn: () => api<{ data: ReviewSummary[] }>("/api/security/access-reviews").then((r) => r.data) });
  const open = reviews.find((r) => !r.completedAt);
  const { data: review } = useQuery({ queryKey: ["access-review", open?.id], enabled: Boolean(open), queryFn: () => api<{ data: Review }>(`/api/security/access-reviews/${open!.id}`).then((r) => r.data) });
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      toast.success(done);
      await queryClient.invalidateQueries({ queryKey: ["access-reviews"] });
      await queryClient.invalidateQueries({ queryKey: ["access-review"] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(null);
    }
  };

  const decide = (item: ReviewItem, decision: "KEEP" | "CHANGE" | "DEACTIVATE") =>
    act(item.id, () => api(`/api/security/access-reviews/${review!.id}/items/${item.id}`, { method: "PATCH", body: { decision } }), t("decided", { name: item.name }));

  return (
    <ComponentCard
      title={t("reviewTitle")}
      desc={review ? t("reviewProgress", { name: review.name, done: review.items.filter((i) => i.decision).length, total: review.items.length }) : t("reviewDesc")}
      action={
        canUpdate && !open ? (
          <Button size="sm" disabled={busy === "start"} onClick={() => act("start", () => api("/api/security/access-reviews", { method: "POST" }), t("started"))}>
            {t("start")}
          </Button>
        ) : null
      }
    >
      {review ? (
        <>
          {review.overdue && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{t("overdue")}</p>}
          <div className="relative overflow-x-auto custom-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  {["user", "role", "regions", "lastLogin", "decision"].map((c) => (
                    <th key={c} className="px-3 py-2.5 text-start font-medium">{t(`cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {review.items.map((i) => (
                  <tr key={i.id}>
                    <td className="px-3 py-2.5">
                      <Link href={`/admin/users/${i.userId}`} className="font-medium text-gray-800 hover:text-brand-500 dark:text-white/90">{i.name}</Link>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{i.email}</p>
                    </td>
                    <td className="px-3 py-2.5">{i.role}</td>
                    <td className="px-3 py-2.5 text-gray-600 dark:text-gray-400">{i.regions.join(", ") === "ALL" ? t("allRegions") : i.regions.join(", ")}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-gray-600 dark:text-gray-400">{i.lastLoginAt ? <DateTime value={i.lastLoginAt} /> : t("never")}</td>
                    <td className="px-3 py-2.5">
                      {i.decision && <Badge size="sm" color={DECISION_COLOR[i.decision]}>{td(i.decision)}</Badge>}
                      {canUpdate && !review.completedAt && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          <Button size="xs" variant="outline" disabled={busy === i.id} onClick={() => decide(i, "KEEP")}>{td("KEEP")}</Button>
                          <Button size="xs" variant="outline" disabled={busy === i.id} onClick={async () => (await decide(i, "CHANGE"), router.push(`/admin/users/${i.userId}/edit`))}>{td("CHANGE")}</Button>
                          <Button size="xs" variant="destructive" disabled={busy === i.id || i.userId === meId} onClick={() => decide(i, "DEACTIVATE")}>{td("DEACTIVATE")}</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canUpdate && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={busy === "complete" || review.items.some((i) => !i.decision)} onClick={() => act("complete", () => api(`/api/security/access-reviews/${review.id}/complete`, { method: "POST" }), t("completed"))}>
                {t("complete")}
              </Button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("noOpen")}</p>
      )}
      {reviews.filter((r) => r.completedAt).length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-medium text-gray-500 dark:text-gray-400">{t("history")}</p>
          <ul className="divide-y divide-gray-100 text-sm dark:divide-gray-800">
            {reviews
              .filter((r) => r.completedAt)
              .map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-gray-800 dark:text-white/90">
                    {r.name} · <DateTime value={r.completedAt} /> · {t("historyCounts", { kept: r.kept, changed: r.changed, deactivated: r.deactivated })}
                  </span>
                  <a href={`/api/security/access-reviews/${r.id}/pdf`} className="text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400">{t("pdf")}</a>
                </li>
              ))}
          </ul>
        </div>
      )}
    </ComponentCard>
  );
}
