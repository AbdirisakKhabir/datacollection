"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast";
import { ApiError, downloadExport } from "@/lib/api-client";

interface ExportButtonProps {
  /** The export API URL (returns { data: { downloadUrl } }). */
  url: string;
  children: React.ReactNode;
  variant?: "outline" | "default";
  size?: "sm" | "default" | "xs";
  className?: string;
}

/**
 * Starts an export (Phase 7 §9.2): asks for the password, a reason or an
 * approval when needed, then downloads the file through its one-time link.
 */
export default function ExportButton({ url, children, variant = "outline", size, className }: ExportButtonProps) {
  const t = useTranslations("security.exports");
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const result = await runExport(url);
      if (result === "requested") toast.success(t("approvalRequested"));
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : t("failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" variant={variant} size={size} className={className} disabled={busy} onClick={run}>
      {busy && <Spinner className="size-4" />}
      {children}
    </Button>
  );
}

export const runExport = downloadExport;
