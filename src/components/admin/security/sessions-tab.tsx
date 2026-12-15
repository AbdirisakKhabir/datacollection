"use client";

import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import SessionList from "@/components/security/session-list";
import TabNav from "./tab-nav";

export interface SecurityTabProps {
  canUpdate: boolean;
  superAdmin: boolean;
  meId: string;
}

/** Security Center › Sessions: every active session; end one or many (step-up). */
export default function SessionsTab({ canUpdate }: SecurityTabProps) {
  const t = useTranslations("security.center");
  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <TabNav active="sessions" />
      <ComponentCard title={t("sessions.title")} desc={t("sessions.desc")}>
        <SessionList mode="all" canEnd={canUpdate} />
      </ComponentCard>
    </>
  );
}
