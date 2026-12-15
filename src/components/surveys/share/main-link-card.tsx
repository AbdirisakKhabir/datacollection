"use client";

import ComponentCard from "@/components/common/component-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { CopyIcon, ShareIcon } from "@/icons";
import { useTranslations } from "next-intl";
import QrDownloads from "./qr-downloads";
import type { ShareLinkRow } from "./types";
import { useCopy } from "./use-copy";

interface MainLinkCardProps {
  link: ShareLinkRow | null;
  surveyId: string;
  isLive: boolean;
}

/** The survey's default link with its QR code. */
export default function MainLinkCard({ link, surveyId, isLive }: MainLinkCardProps) {
  const t = useTranslations("share");
  const copy = useCopy();

  if (!link) {
    return (
      <ComponentCard title={t("mainTitle")}>
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("notPublished")}</p>
      </ComponentCard>
    );
  }

  return (
    <ComponentCard title={t("mainTitle")} desc={isLive ? t("mainDesc") : t("notLive")}>
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by our API, already sized */}
        <img
          src={`/api/share-links/${link.id}/qr?format=svg`}
          alt={t("qrAlt", { name: link.name })}
          className="size-40 shrink-0 rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-700"
        />
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 py-1 ps-3 pe-1 dark:border-gray-700 dark:bg-white/3">
            <span dir="ltr" className="min-w-0 flex-1 truncate font-mono text-sm text-gray-800 dark:text-white/90">
              {link.url}
            </span>
            <Button size="sm" onClick={() => copy(link.url)}>
              <CopyIcon className="size-4" />
              {t("copy")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={link.url} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ShareIcon className="size-4" />
              {t("open")}
            </a>
            <a href={`${link.url}?test=1`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
              {t("openTest")}
            </a>
          </div>
          <QrDownloads linkId={link.id} surveyId={surveyId} />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {t("stats", { visits: link.visits, starts: link.starts, completes: link.completes })}
          </p>
        </div>
      </div>
    </ComponentCard>
  );
}
