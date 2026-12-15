"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslations } from "next-intl";
import QrDownloads from "./qr-downloads";
import type { ShareLinkRow } from "./types";

interface QrDialogProps {
  link: ShareLinkRow | null;
  onClose: () => void;
}

/** One link's QR code with its downloads. */
export default function QrDialog({ link, onClose }: QrDialogProps) {
  const t = useTranslations("share");
  return (
    <Dialog open={Boolean(link)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{link?.name}</DialogTitle>
        </DialogHeader>
        {link && (
          <div className="flex flex-col items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by our API */}
            <img src={`/api/share-links/${link.id}/qr?format=svg`} alt={t("qrAlt", { name: link.name })} className="size-56 rounded-lg border border-gray-200 bg-white p-1 dark:border-gray-700" />
            <p dir="ltr" className="font-mono text-xs break-all text-gray-600 dark:text-gray-400">
              {link.url}
            </p>
            <QrDownloads linkId={link.id} surveyId={link.surveyId} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
