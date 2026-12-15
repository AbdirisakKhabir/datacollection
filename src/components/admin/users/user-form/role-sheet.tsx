"use client";

import PermissionSummary from "@/components/admin/roles/permission-summary";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTranslations } from "next-intl";
import type { RoleOption } from "../types";

interface RoleSheetProps {
  role: RoleOption | null;
  permissions: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function RoleSheet({ role, permissions, open, onOpenChange }: RoleSheetProps) {
  const t = useTranslations("users.roleSheet");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t("title", { role: role?.name ?? "" })}</SheetTitle>
          {role?.description && <SheetDescription>{role.description}</SheetDescription>}
        </SheetHeader>
        <PermissionSummary permissions={permissions} isLocked={role?.isLocked} emptyText={t("empty")} />
      </SheetContent>
    </Sheet>
  );
}
