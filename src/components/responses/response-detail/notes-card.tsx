"use client";

import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ResponseDetail } from "../types";

interface NotesCardProps {
  r: ResponseDetail;
  onChanged: (r: ResponseDetail) => void;
}

/** Internal notes and the test flag (responses.update). */
export default function NotesCard({ r, onChanged }: NotesCardProps) {
  const t = useTranslations("responses.notes");
  const tc = useTranslations("common");
  const can = useCan();
  const toast = useToast();
  const [notes, setNotes] = useState(r.notes ?? "");
  const [busy, setBusy] = useState(false);
  const editable = can("responses.update");

  const save = async (body: { notes?: string; isTest?: boolean }) => {
    setBusy(true);
    try {
      const res = await api<{ data: ResponseDetail }>(`/api/responses/${r.id}`, { method: "PATCH", body });
      onChanged(res.data);
      toast.success(body.isTest === undefined ? t("saved") : t(body.isTest ? "markedTest" : "markedReal"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc("genericError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ComponentCard title={t("title")}>
      <div className="space-y-4">
        <Textarea rows={4} maxLength={2000} value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)} placeholder={t("placeholder")} aria-label={t("title")} />
        {editable && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <Switch checked={r.isTest} disabled={busy} onCheckedChange={(on) => save({ isTest: on })} />
              {t("isTest")}
            </label>
            <Button size="sm" disabled={busy || notes === (r.notes ?? "")} onClick={() => save({ notes })}>
              {tc("save")}
            </Button>
          </div>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400">{t("testHint")}</p>
      </div>
    </ComponentCard>
  );
}
