"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { formatDuration, QualityBadge, ResponseStatusBadge } from "@/components/responses/status-badge";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import DataTable from "../common/data-table";
import type { ResponseReport } from "./types";

type Recent = NonNullable<ResponseReport["recent"]>[number];

/** The 20 newest matching responses, linking to each one and to the full list. */
export default function RecentTable({ rows, listHref }: { rows: Recent[]; listHref: string }) {
  const t = useTranslations("analysisReports.responses");
  const tr = useTranslations("responses");
  return (
    <ComponentCard
      title={t("recent")}
      desc={
        <Link href={listHref} className="text-brand-500 hover:text-brand-600 dark:text-brand-400">
          {t("openList")}
        </Link>
      }
    >
      <DataTable
        rows={rows}
        rowKey={(r) => r.id}
        empty={t("empty")}
        columns={[
          { key: "ref", label: t("cols.response"), render: (r) => <Link href={`/responses/${r.id}`} className="font-mono text-brand-500 hover:text-brand-600 dark:text-brand-400">{r.ref}</Link> },
          { key: "survey", label: t("cols.survey"), render: (r) => <span className="font-mono text-xs">{r.survey}</span> },
          { key: "status", label: t("cols.status"), render: (r) => <ResponseStatusBadge status={r.status as never} /> },
          { key: "quality", label: t("cols.quality"), render: (r) => <QualityBadge status={r.quality as never} /> },
          { key: "channel", label: t("cols.channel"), render: (r) => tr(`channels.${r.channel}`) },
          { key: "region", label: t("cols.region"), render: (r) => r.region ?? "—" },
          { key: "started", label: t("cols.started"), render: (r) => <DateTime value={r.startedAt} /> },
          { key: "time", label: t("cols.time"), align: "end", render: (r) => formatDuration(r.durationSeconds) },
        ]}
      />
    </ComponentCard>
  );
}
