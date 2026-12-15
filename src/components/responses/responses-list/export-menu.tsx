"use client";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { DownloadIcon } from "@/icons";
import { ApiError, downloadExport, toQuery } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";

interface ExportMenuProps {
  filters: Record<string, string | undefined>;
}

/** Excel (the answers as written) or CSV (option values). Needs a survey filter. */
export default function ExportMenu({ filters }: ExportMenuProps) {
  const t = useTranslations("responses.export");
  const tc = useTranslations("common");
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const download = async (format: "xlsx" | "csv", labels: string) => {
    setBusy(true);
    try {
      // Phase 7 §9.2: step-up / reason / approval when needed, then a one-time link.
      const result = await downloadExport(`/api/responses/export${toQuery({ ...filters, format, labels })}`);
      if (result === "started") toast.success(t("started"));
      if (result === "requested") toast.success(t("approvalRequested"));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : tc("genericError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" disabled={busy} />}>
        {busy ? <Spinner className="size-4" /> : <DownloadIcon className="size-5" />}
        {busy ? t("exporting") : t("export")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuItem onClick={() => download("xlsx", "labels")}>{t("xlsxAnswerLabels")}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => download("csv", "values")}>{t("csv")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
