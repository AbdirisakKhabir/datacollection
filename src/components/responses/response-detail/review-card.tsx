"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { AlertTriangleIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { QualityBadge } from "../status-badge";
import type { ResponseDetail } from "../types";

interface ReviewCardProps {
  r: ResponseDetail;
  onChanged: (r: ResponseDetail) => void;
}

/** Quality flags and the approve / reject decision. */
export default function ReviewCard({ r, onChanged }: ReviewCardProps) {
  const t = useTranslations("responses.review");
  const tc = useTranslations("common");
  const can = useCan();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const canReview = can("data_quality.approve") && r.status === "COMPLETED";

  const decide = async (decision: "approve" | "reject") => {
    setBusy(true);
    try {
      const res = await api<{ data: ResponseDetail }>(`/api/responses/${r.id}/review`, { method: "POST", body: { decision, reason } });
      onChanged(res.data);
      setReason("");
      toast.success(t(decision === "approve" ? "approved" : "rejected", { ref: r.ref }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("genericError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ComponentCard title={t("title")} action={<QualityBadge status={r.qualityStatus} />}>
      <div className="space-y-4 text-sm">
        {r.flags.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400">{t("noFlags")}</p>
        ) : (
          <ul className="space-y-2">
            {r.flags.map((f) => (
              <li key={f.code} className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                <span>
                  <span className="font-medium">{t.has(`flags.${f.code}`) ? t(`flags.${f.code}`) : f.code}</span> — {f.reason}
                </span>
              </li>
            ))}
          </ul>
        )}
        {r.reviewedBy && r.reviewedAt && (
          <p className="text-gray-600 dark:text-gray-400">
            {t("reviewedBy", { name: r.reviewedBy.name })} · <DateTime value={r.reviewedAt} />
            {r.rejectReason && <span className="block text-gray-800 dark:text-white/90">“{r.rejectReason}”</span>}
          </p>
        )}
        {canReview && (
          <div className="space-y-3 border-t border-gray-100 pt-4 dark:border-gray-800">
            <Input value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder={t("reasonPlaceholder")} aria-label={t("reason")} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy || r.qualityStatus === "APPROVED"} onClick={() => decide("approve")}>
                {t("approve")}
              </Button>
              <Button size="sm" variant="destructive" disabled={busy || r.qualityStatus === "REJECTED"} onClick={() => decide("reject")}>
                {t("reject")}
              </Button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400">{t("hint")}</p>
          </div>
        )}
      </div>
    </ComponentCard>
  );
}
