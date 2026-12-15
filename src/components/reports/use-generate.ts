"use client";

import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { RunRow } from "./types";

/** Downloads a file through the browser. */
export async function downloadRunFile(runId: string) {
  const res = await fetch(`/api/report-runs/${runId}/download`);
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? res.statusText);
  const blob = await res.blob();
  const name = decodeURIComponent(res.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/)?.[1] ?? "report");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Starts a PDF/Excel run, polls it ("Preparing your PDF…"), then downloads it. */
export function useGenerate() {
  const t = useTranslations("reports.ui");
  const toast = useToast();
  const [busy, setBusy] = useState<null | "PDF" | "XLSX">(null);

  const generate = async (reportId: string, format: "PDF" | "XLSX") => {
    setBusy(format);
    try {
      const { data } = await api<{ data: { id: string } }>(`/api/reports/${reportId}/generate`, { method: "POST", body: { format } });
      const started = Date.now();
      for (;;) {
        await new Promise((r) => setTimeout(r, 1200));
        const run = (await api<{ data: RunRow }>(`/api/report-runs/${data.id}`)).data;
        if (run.status === "SUCCESS") {
          await downloadRunFile(run.id);
          break;
        }
        if (run.status === "FAILED") throw new Error(run.error ?? t("failed"));
        if (Date.now() - started > 90_000) throw new Error(t("tooSlow"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  return { generate, busy };
}
