"use client";

import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { PlusIcon } from "@/icons";
import { useCan } from "@/lib/can";
import { useTranslations } from "next-intl";
import { useState } from "react";
import RolesList from ".";
import type { RoleSummary } from "../types";

/** Page header with the "New role" button plus the roles grid. */
export default function RolesPage({ initial }: { initial: RoleSummary[] }) {
  const t = useTranslations("roles");
  const can = useCan();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      <PageBreadcrumb
        pageTitle={t("title")}
        actions={
          can("roles.create") && (
            <Button onClick={() => setCreateOpen(true)}>
              <PlusIcon className="size-5" />
              {t("newRole")}
            </Button>
          )
        }
      />
      <RolesList initial={initial} createOpen={createOpen} onCreateOpenChange={setCreateOpen} />
    </>
  );
}
