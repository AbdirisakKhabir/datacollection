"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { PlusIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import type { RegionRef } from "../common/types";
import LinkDialog from "./link-dialog";
import LinksTable from "./links-table";
import MainLinkCard from "./main-link-card";
import QrDialog from "./qr-dialog";
import ShareMessage from "./share-message";
import type { ShareLinkRow } from "./types";
import { useCopy } from "./use-copy";

interface ShareSurveyProps {
  surveyId: string;
  title: string;
  isLive: boolean;
  regions: RegionRef[];
  initial: ShareLinkRow[];
}

/** Share page: main link + QR, invitation text, and the tracked links. */
export default function ShareSurvey({ surveyId, title, isLive, regions, initial }: ShareSurveyProps) {
  const t = useTranslations("share");
  const toast = useToast();
  const can = useCan();
  const copy = useCopy();
  const [rows, setRows] = useState(initial);
  const [dialog, setDialog] = useState<ShareLinkRow | "new" | null>(null);
  const [qr, setQr] = useState<ShareLinkRow | null>(null);
  const [toDelete, setToDelete] = useState<ShareLinkRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const main = rows.find((r) => r.source === "DEFAULT") ?? null;

  const replace = (row: ShareLinkRow) => setRows((list) => (list.some((r) => r.id === row.id) ? list.map((r) => (r.id === row.id ? row : r)) : [...list, row]));

  const toggle = useCallback(
    async (row: ShareLinkRow) => {
      try {
        const res = await api<{ data: ShareLinkRow }>(`/api/share-links/${row.id}`, { method: "PATCH", body: { isActive: !row.isActive } });
        replace(res.data);
        toast.success(t(res.data.isActive ? "toasts.on" : "toasts.off", { name: row.name }));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e));
      }
    },
    [t, toast],
  );

  const remove = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/share-links/${toDelete.id}`, { method: "DELETE" });
      setRows((list) => list.filter((r) => r.id !== toDelete.id));
      toast.success(t("toasts.deleted", { name: toDelete.name }));
      setToDelete(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  };

  const onCopy = useCallback((r: ShareLinkRow) => copy(r.url), [copy]);
  const canCreate = can("distributions.create") && Boolean(main);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <MainLinkCard link={main} surveyId={surveyId} isLive={isLive} />
        {main && <ShareMessage title={title} url={main.url} />}
      </div>

      <ComponentCard
        title={t("linksTitle")}
        desc={t("linksDesc")}
        bodyClassName="p-0 sm:p-0"
        action={
          canCreate && (
            <Button size="sm" onClick={() => setDialog("new")}>
              <PlusIcon className="size-4" />
              {t("new")}
            </Button>
          )
        }
      >
        <LinksTable
          rows={rows}
          canEdit={can("distributions.update")}
          canDelete={can("distributions.delete")}
          onCopy={onCopy}
          onQr={setQr}
          onEdit={setDialog}
          onToggle={toggle}
          onDelete={setToDelete}
        />
      </ComponentCard>

      <LinkDialog
        surveyId={surveyId}
        regions={regions}
        target={dialog}
        onClose={() => setDialog(null)}
        onSaved={(row, created) => {
          replace(row);
          setDialog(null);
          toast.success(t(created ? "toasts.created" : "toasts.saved", { name: row.name }));
        }}
      />
      <QrDialog link={qr} onClose={() => setQr(null)} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t("deleteTitle", { name: toDelete?.name ?? "" })}
        description={t("deleteBody")}
        confirmLabel={t("delete")}
        destructive
        pending={deleting}
        onConfirm={remove}
      />
    </div>
  );
}
