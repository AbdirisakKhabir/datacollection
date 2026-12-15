"use client";

import { useTranslations } from "next-intl";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import type { SecurityTabProps } from "../sessions-tab";
import TabNav from "../tab-nav";
import AccessReport from "./access-report";
import Approvals from "./approvals";
import ReviewCard from "./review-card";

/** Security Center › Access: reviews, "Who can do what", approvals (Phase 7 §4). */
export default function AccessTab({ canUpdate, meId }: SecurityTabProps) {
  const t = useTranslations("security.center");
  return (
    <>
      <PageBreadcrumb pageTitle={t("title")} description={t("subtitle")} />
      <TabNav active="access" />
      <div className="space-y-6">
        <ReviewCard canUpdate={canUpdate} meId={meId} />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <AccessReport />
          <Approvals canUpdate={canUpdate} meId={meId} />
        </div>
      </div>
    </>
  );
}
