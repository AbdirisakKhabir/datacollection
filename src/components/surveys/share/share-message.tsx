"use client";

import ComponentCard from "@/components/common/component-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CopyIcon, WhatsappIcon } from "@/icons";
import { publicMessages, pt } from "@/lib/public-messages";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useCopy } from "./use-copy";

interface ShareMessageProps {
  title: string;
  url: string;
}

/** A ready-to-send invitation the user can edit before copying or sending. */
export default function ShareMessage({ title, url }: ShareMessageProps) {
  const t = useTranslations("share");
  const copy = useCopy();
  const [text, setText] = useState(() => pt(publicMessages(), "shareMessage", { title, url }));

  return (
    <ComponentCard title={t("messageTitle")} desc={t("messageDesc")}>
      <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label={t("messageTitle")} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => copy(text)}>
          <CopyIcon className="size-4" />
          {t("copyMessage")}
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <WhatsappIcon className="size-4" />
          {t("sendWhatsapp")}
        </a>
      </div>
    </ComponentCard>
  );
}
