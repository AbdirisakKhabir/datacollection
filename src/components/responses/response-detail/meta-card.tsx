"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { formatDuration } from "../status-badge";
import type { ResponseDetail } from "../types";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-5 gap-3 py-2 text-sm">
      <dt className="col-span-2 text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="col-span-3 break-words text-gray-800 dark:text-white/90">{children ?? "—"}</dd>
    </div>
  );
}

/** Who, how and when. */
export default function MetaCard({ r }: { r: ResponseDetail }) {
  const t = useTranslations("responses");
  const ts = useTranslations("share.sources");
  return (
    <ComponentCard title={t("detail.details")}>
      <dl className="divide-y divide-gray-100 dark:divide-gray-800">
        <Item label={t("columns.survey")}>
          <Link href={`/surveys/${r.survey.id}/responses`} className="text-brand-500 hover:text-brand-600 dark:text-brand-400">
            {r.survey.code} {r.survey.title}
          </Link>
          {r.versionNo && <span className="ms-1 text-gray-500 dark:text-gray-400">· v{r.versionNo}</span>}
        </Item>
        <Item label={t("columns.channel")}>{t(`channels.${r.channel}`)}</Item>
        <Item label={t("columns.link")}>{r.shareLink ? `${r.shareLink.name} (${ts(r.shareLink.source)})` : null}</Item>
        <Item label={t("columns.region")}>{r.region?.name}</Item>
        <Item label={t("detail.customerType")}>{r.customerType ? t(`customerTypes.${r.customerType}`) : null}</Item>
        <Item label={t("columns.phone")}>{r.phone ? <span dir="ltr" className="font-mono">{r.phone}</span> : null}</Item>
        <Item label={t("detail.device")}>{[r.deviceType && t(`devices.${r.deviceType}`), r.browser].filter(Boolean).join(" · ") || null}</Item>
        <Item label={t("columns.started")}>
          <DateTime value={r.startedAt} />
        </Item>
        <Item label={t("detail.completed")}>{r.completedAt ? <DateTime value={r.completedAt} /> : null}</Item>
        <Item label={t("columns.duration")}>{formatDuration(r.durationSeconds)}</Item>
      </dl>
    </ComponentCard>
  );
}
