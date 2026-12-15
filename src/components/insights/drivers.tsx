"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Donut from "@/components/charts/donut";
import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import ScoreBars from "@/components/charts/score-bars";
import ComponentCard from "@/components/common/component-card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/utils";
import { signed, type InsightsDriver } from "./types";

interface DriversProps {
  drivers: InsightsDriver[];
  overall: number;
  min: number;
  max: number;
}

const fmt = (v: number) => String(Math.round(v * 10) / 10);

const STRENGTH_COLOR = {
  strong: "success",
  moderate: "primary",
  weak: "gray",
  none: "gray",
} as const;

/** Which questions go with the score, strongest first; open one to see the score per answer. */
export default function Drivers({
  drivers,
  overall,
  min,
  max: top,
}: DriversProps) {
  const t = useTranslations("insights.drivers");
  const [open, setOpen] = useState<string | null>(drivers[0]?.key ?? null);
  const max = Math.max(0.01, ...drivers.map((d) => d.effect));
  return (
    <ComponentCard title={t("title")} desc={t("desc")}>
      {drivers.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("none")}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-5">
            <div className="md:col-span-2">
              <p className="mb-1 text-center text-xs text-gray-500 dark:text-gray-400">
                {t("influence")}
              </p>
              <Donut
                height={170}
                data={drivers
                  .filter((d) => d.effect > 0)
                  .slice(0, 6)
                  .map((d) => ({
                    label:
                      d.label.length > 30
                        ? `${d.label.slice(0, 29)}…`
                        : d.label,
                    count: Math.max(1, Math.round(d.effect * 1000)),
                  }))}
              />
            </div>
            <div className="md:col-span-3">
              <p className="mb-1 text-xs text-gray-500 dark:text-gray-400">
                {t("importance")}
              </p>
              <HorizontalBars
                showPct={false}
                data={drivers.map((d) => ({
                  label:
                    d.label.length > 30 ? `${d.label.slice(0, 29)}…` : d.label,
                  count: Math.round(d.effect * 100),
                  color:
                    d.strength === "strong"
                      ? BRAND.green
                      : d.strength === "moderate"
                        ? BRAND.blue
                        : BRAND.grey,
                }))}
              />
            </div>
          </div>
          <ul className="mt-4 divide-y divide-gray-100 dark:divide-gray-800">
            {drivers.map((d) => (
              <li key={d.key} className="py-3 first:pt-0">
                <button
                  type="button"
                  aria-expanded={open === d.key}
                  onClick={() => setOpen(open === d.key ? null : d.key)}
                  className="w-full text-start"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-800 dark:text-white/90">
                      {d.label}
                    </span>
                    <span className="flex items-center gap-2">
                      {d.direction != null && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {t(d.direction > 0 ? "higherBetter" : "lowerBetter")}
                        </span>
                      )}
                      <Badge
                        size="sm"
                        color={
                          STRENGTH_COLOR[
                            d.strength as keyof typeof STRENGTH_COLOR
                          ]
                        }
                      >
                        {t(`strength.${d.strength}` as "strength.strong")}
                      </Badge>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        d.strength === "strong"
                          ? "bg-green-500"
                          : d.strength === "moderate"
                            ? "bg-brand-500"
                            : "bg-gray-400",
                      )}
                      style={{
                        width: `${Math.round((d.effect / max) * 100)}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {t("explains", { pct: Math.round(d.effect * 100), n: d.n })}
                  </p>
                </button>
                {open === d.key && d.groups.length > 0 && (
                  <div className="mt-3">
                    <ScoreBars
                      min={min}
                      max={top}
                      overall={overall}
                      data={d.groups.slice(0, 12).map((g) => ({
                        label: g.label,
                        score: g.score,
                        n: g.n,
                      }))}
                    />
                    <table className="mt-2 w-full text-xs">
                      <thead>
                        <tr className="text-gray-500 dark:text-gray-400">
                          <th className="py-1 text-start font-medium">
                            {t("answer")}
                          </th>
                          <th className="py-1 text-end font-medium">
                            {t("people")}
                          </th>
                          <th className="py-1 text-end font-medium">
                            {t("score")}
                          </th>
                          <th className="py-1 text-end font-medium">
                            {t("vsAll")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {d.groups.map((g) => (
                          <tr
                            key={g.key}
                            className={cn(
                              g.n < 10 && "text-gray-400 dark:text-gray-600",
                            )}
                          >
                            <td className="py-1 text-gray-700 dark:text-gray-300">
                              {g.label}
                            </td>
                            <td className="py-1 text-end">
                              {g.n} ({g.share}%)
                            </td>
                            <td className="py-1 text-end font-medium">
                              {fmt(g.score)}
                            </td>
                            <td
                              className={cn(
                                "py-1 text-end",
                                g.score >= overall
                                  ? "text-green-600 dark:text-green-500"
                                  : "text-red-600 dark:text-red-400",
                              )}
                            >
                              {signed(g.score - overall)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </ComponentCard>
  );
}
