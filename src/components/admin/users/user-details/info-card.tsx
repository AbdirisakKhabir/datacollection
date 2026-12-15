"use client";

import ComponentCard from "@/components/common/component-card";
import { DateTime } from "@/components/common/date-time";
import { useTranslations } from "next-intl";
import type { UserDetailsData } from "../types";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="mb-1 text-xs text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-sm font-medium break-words text-gray-800 dark:text-white/90">{children}</dd>
    </div>
  );
}

export default function InfoCard({ user }: { user: UserDetailsData }) {
  const t = useTranslations("users");
  const tc = useTranslations("common");
  const none = <span className="text-gray-400">{tc("none")}</span>;

  return (
    <ComponentCard title={t("details.info")}>
      <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Item label={t("details.email")}>{user.email}</Item>
        <Item label={t("details.phone")}>{user.phone ? <span dir="ltr">{user.phone}</span> : none}</Item>
        <Item label={t("details.language")}>{t(`language.${user.language}`)}</Item>
        <Item label={t("details.regions")}>
          {user.regionScope === "ALL" ? t("allRegions") : user.regions.map((r) => r.name).join(", ")}
        </Item>
        <Item label={t("details.createdOn")}>
          <DateTime value={user.createdAt} />
        </Item>
        <Item label={t("details.createdBy")}>{user.createdBy?.name ?? none}</Item>
        <Item label={t("details.lastLogin")}>
          <DateTime value={user.lastLoginAt} />
        </Item>
        <Item label={t("details.lastLoginIp")}>{user.lastLoginIp ?? none}</Item>
      </dl>
    </ComponentCard>
  );
}
