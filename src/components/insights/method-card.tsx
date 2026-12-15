"use client";

import { useTranslations } from "next-intl";
import ComponentCard from "@/components/common/component-card";
import type { Insights } from "./types";

/** How the numbers are made, and what to keep in mind (sample, flags). */
export default function MethodCard({ data }: { data: Insights }) {
  const t = useTranslations("insights.method");
  const metric = data.target?.metric ?? null;
  return (
    <ComponentCard title={t("title")}>
      <ul className="list-disc space-y-1.5 ps-5 text-sm text-gray-600 dark:text-gray-400">
        {metric ? (
          <li>
            {t(
              metric === "nps"
                ? "scoreNps"
                : metric === "csat"
                  ? "scoreCsat"
                  : metric === "share"
                    ? "scoreShare"
                    : "scoreMean",
            )}
          </li>
        ) : (
          <li>{t("noScore")}</li>
        )}
        {metric && <li>{t("drivers")}</li>}
        {metric && <li>{t("opportunities")}</li>}
        {data.sampled && (
          <li>
            {t("sampled", {
              analysed: data.analysed.toLocaleString(),
              total: data.total.toLocaleString(),
            })}
          </li>
        )}
        <li>
          {data.quality.excludeFlagged
            ? t("flaggedExcluded")
            : t("flaggedIncluded", { share: data.quality.flaggedShare })}
        </li>
        <li>{t("association")}</li>
      </ul>
    </ComponentCard>
  );
}
