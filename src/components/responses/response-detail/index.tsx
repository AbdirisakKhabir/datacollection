"use client";

import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { TrashBinIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { QualityBadge, ResponseStatusBadge } from "../status-badge";
import type { ResponseDetail as Detail } from "../types";
import AnswersCard from "./answers-card";
import FieldCard from "./field-card";
import MetaCard from "./meta-card";
import NotesCard from "./notes-card";
import ReviewCard from "./review-card";

/** One response: answers, details, quality review, notes. */
export default function ResponseDetail({ initial }: { initial: Detail }) {
  const t = useTranslations("responses");
  const toast = useToast();
  const can = useCan();
  const router = useRouter();
  const [r, setR] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    try {
      await api(`/api/responses/${r.id}`, { method: "DELETE" });
      toast.success(t("detail.deleted", { ref: r.ref }));
      router.push(`/surveys/${r.survey.id}/responses`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      setDeleting(false);
    }
  };

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("detail.title", { ref: r.ref })}
        items={[
          { label: t("title"), href: "/responses" },
          { label: r.survey.code, href: `/surveys/${r.survey.id}/responses` },
        ]}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ResponseStatusBadge status={r.status} />
            <QualityBadge status={r.qualityStatus} />
            {r.isTest && <Badge size="sm" color="light">{t("test")}</Badge>}
          </span>
        }
        actions={
          can("responses.delete") && (
            <Button variant="outline" onClick={() => setConfirm(true)}>
              <TrashBinIcon className="size-4" />
              {t("detail.delete")}
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <AnswersCard answers={r.answers} responseId={r.id} />
        </div>
        <div className="space-y-6">
          <ReviewCard r={r} onChanged={setR} />
          <MetaCard r={r} />
          {r.field && <FieldCard field={r.field} />}
          <NotesCard r={r} onChanged={setR} />
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("detail.deleteTitle", { ref: r.ref })}
        description={t("detail.deleteBody")}
        confirmLabel={t("detail.delete")}
        destructive
        pending={deleting}
        onConfirm={remove}
      />
    </>
  );
}
