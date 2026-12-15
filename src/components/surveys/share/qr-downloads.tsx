"use client";

import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { DownloadIcon, PrinterIcon } from "@/icons";
import { useTranslations } from "next-intl";

interface QrDownloadsProps {
  linkId: string;
  surveyId: string;
}

/** PNG / SVG downloads and the printable poster for one link. */
export default function QrDownloads({ linkId, surveyId }: QrDownloadsProps) {
  const t = useTranslations("share");
  const qr = `/api/share-links/${linkId}/qr`;
  const cls = buttonVariants({ variant: "outline", size: "sm" });
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`${qr}?format=png&size=1024&download=1`} className={cls} download>
        <DownloadIcon className="size-4" />
        {t("downloadPng")}
      </a>
      <a href={`${qr}?format=svg&download=1`} className={cls} download>
        <DownloadIcon className="size-4" />
        {t("downloadSvg")}
      </a>
      <Link href={`/surveys/${surveyId}/poster?link=${linkId}`} target="_blank" className={cls}>
        <PrinterIcon className="size-4" />
        {t("printPoster")}
      </Link>
    </div>
  );
}
