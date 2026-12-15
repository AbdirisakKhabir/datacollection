"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import { DateTime } from "@/components/common/date-time";
import OptionSelect from "@/components/common/option-select";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Link, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useState } from "react";
import CompareView, { type CompareResult } from "./compare-view";

export interface VersionRow {
  id: string;
  versionNo: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED";
  changeNote: string | null;
  publishedAt: string | null;
  publishedBy: { name: string } | null;
  questionCount: number;
  isCurrent: boolean;
}

export default function VersionsList({ surveyId, versions, language, archived }: { surveyId: string; versions: VersionRow[]; language: string; archived: boolean }) {
  const t = useTranslations("surveys.versionsPage");
  const toast = useToast();
  const router = useRouter();
  const can = useCan();
  const hasDraft = versions.some((v) => v.status === "DRAFT");
  const [a, setA] = useState(versions[1]?.id ?? "");
  const [b, setB] = useState(versions[0]?.id ?? "");
  const [result, setResult] = useState<CompareResult | null>(null);
  const [restore, setRestore] = useState<VersionRow | null>(null);

  const compare = async () => {
    try {
      const res = await api<{ data: CompareResult }>(`/api/surveys/${surveyId}/versions/compare?a=${a}&b=${b}`);
      setResult(res.data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const doRestore = async () => {
    if (!restore) return;
    try {
      await api(`/api/surveys/${surveyId}/versions/${restore.id}/restore`, { method: "POST" });
      toast.success(t("restored", { n: restore.versionNo }));
      setRestore(null);
      router.push(`/surveys/${surveyId}/builder`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const options = versions.map((v) => ({ value: v.id, label: `v${v.versionNo} · ${t(`vstatus.${v.status}`)}` }));

  return (
    <div className="space-y-6">
      <ComponentCard bodyClassName="p-0 sm:p-0">
        <div className="max-w-full relative overflow-x-auto custom-scrollbar">
          <table className="w-full text-sm">
            <thead className="border-b border-gray-100 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <tr>
                {["version", "status", "published", "by", "note", "questions"].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-medium first:ps-6">{t(h)}</th>
                ))}
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {versions.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3 ps-6 font-medium text-gray-800 dark:text-white/90">
                    v{v.versionNo} {v.isCurrent && <Badge size="sm" color="success" className="ms-1">{t("current")}</Badge>}
                  </td>
                  <td className="px-4 py-3"><Badge size="sm" color={v.status === "PUBLISHED" ? "success" : v.status === "DRAFT" ? "warning" : "gray"}>{t(`vstatus.${v.status}`)}</Badge></td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{v.publishedAt ? <DateTime value={v.publishedAt} /> : "—"}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{v.publishedBy?.name ?? "—"}</td>
                  <td className="max-w-64 truncate px-4 py-3 text-gray-600 dark:text-gray-300">{v.changeNote ?? "—"}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{v.questionCount}</td>
                  <td className="px-4 py-3 pe-6">
                    <div className="flex justify-end gap-2">
                      <Link href={v.status === "DRAFT" ? `/surveys/${surveyId}/builder` : `/surveys/${surveyId}/versions/${v.id}`} className={buttonVariants({ variant: "outline", size: "xs" })}>
                        {t("view")}
                      </Link>
                      {v.status !== "DRAFT" && can("surveys.update") && !archived && (
                        <Button variant="ghost" size="xs" disabled={hasDraft} title={hasDraft ? t("draftExists") : undefined} onClick={() => setRestore(v)}>
                          {t("restore")}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ComponentCard>

      {versions.length > 1 && (
        <ComponentCard title={t("compareTitle")}>
          <div className="mb-5 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs text-gray-500">{t("compareA")}<OptionSelect size="sm" className="w-48" value={a} onChange={setA} options={options} /></label>
            <label className="flex flex-col gap-1 text-xs text-gray-500">{t("compareB")}<OptionSelect size="sm" className="w-48" value={b} onChange={setB} options={options} /></label>
            <Button size="sm" disabled={!a || !b || a === b} onClick={compare}>{t("compare")}</Button>
          </div>
          {result && <CompareView result={result} language={language} />}
        </ComponentCard>
      )}

      <ConfirmDialog
        open={Boolean(restore)}
        onOpenChange={(open) => !open && setRestore(null)}
        title={t("restoreTitle", { n: restore?.versionNo ?? "" })}
        description={t("restoreBody", { n: restore?.versionNo ?? "" })}
        confirmLabel={t("restore")}
        onConfirm={doRestore}
      />
    </div>
  );
}
