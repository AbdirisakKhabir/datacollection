"use client";

import ComponentCard from "@/components/common/component-card";
import ConfirmDialog from "@/components/common/confirm-dialog";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { PlusIcon } from "@/icons";
import { api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import type { FeatureCollection } from "geojson";
import { useTranslations } from "next-intl";
import { useState } from "react";
import MapCard from "./map-card";
import RegionDialog from "./region-dialog";
import RegionsTable from "./regions-table";
import type { DialogTarget, MapStatus, RegionNode, RegionRow } from "./types";

interface RegionsPageProps {
  tree: RegionNode[];
  geo: FeatureCollection | null;
  mapStatus: MapStatus | null;
}

/** Administration › Regions: the region → district tree and the region map (spec §3). */
export default function RegionsPage({ tree: initial, geo, mapStatus }: RegionsPageProps) {
  const t = useTranslations("regions");
  const toast = useToast();
  const router = useRouter();
  const can = useCan();
  const [tree, setTree] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setTree(initial);
  }
  const [dialog, setDialog] = useState<DialogTarget>(null);
  const [toDelete, setToDelete] = useState<RegionRow | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => router.refresh();

  const toggle = async (r: RegionRow) => {
    try {
      await api(`/api/regions/${r.id}`, { method: "PATCH", body: { isActive: !r.isActive } });
      toast.success(t(r.isActive ? "toasts.deactivated" : "toasts.activated", { name: r.name }));
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
      await api(`/api/regions/${toDelete.id}`, { method: "DELETE" });
      toast.success(t("toasts.deleted", { name: toDelete.name }));
      setToDelete(null);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      setToDelete(null);
    } finally {
      setBusy(false);
    }
  };

  const reorder = async (ids: string[], next: RegionNode[]) => {
    const before = tree;
    setTree(next);
    try {
      await api("/api/regions/reorder", { method: "POST", body: { ids } });
    } catch (e) {
      setTree(before);
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const names = Object.fromEntries(tree.map((r) => [r.code, r.name]));

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        description={t("subtitle")}
        actions={
          can("regions.create") && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setDialog({ mode: "new", type: "DISTRICT" })}>
                <PlusIcon className="size-4" />
                {t("addDistrict")}
              </Button>
              <Button onClick={() => setDialog({ mode: "new", type: "REGION" })}>
                <PlusIcon className="size-4" />
                {t("addRegion")}
              </Button>
            </div>
          )
        }
      />
      <div className="space-y-6">
        <ComponentCard bodyClassName="p-0 sm:p-0" title={t("listTitle")} desc={t("listHelp")}>
          <RegionsTable
            tree={tree}
            onReorder={reorder}
            actions={{
              canUpdate: can("regions.update"),
              canCreate: can("regions.create"),
              canDelete: can("regions.delete"),
              onEdit: (region) => setDialog({ mode: "edit", region }),
              onToggle: toggle,
              onDelete: setToDelete,
              onAddDistrict: (r) => setDialog({ mode: "new", type: "DISTRICT", parentId: r.id }),
            }}
          />
        </ComponentCard>
        <MapCard geo={geo} status={mapStatus} names={names} canUpdate={can("regions.update")} onChanged={refresh} />
      </div>
      {dialog && (
        <RegionDialog
          key={dialog.mode === "edit" ? dialog.region.id : `${dialog.type}-${dialog.parentId ?? ""}`}
          target={dialog}
          regions={tree.filter((r) => r.isActive)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t("deleteTitle", { name: toDelete?.name ?? "" })}
        description={t("deleteBody")}
        confirmLabel={t("delete")}
        destructive
        pending={busy}
        onConfirm={remove}
      />
    </>
  );
}
