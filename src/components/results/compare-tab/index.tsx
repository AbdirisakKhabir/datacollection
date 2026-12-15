"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api-client";
import type { CompareResult } from "@/lib/analytics-types";
import { COMPARE_BY } from "@/lib/validation/analytics";
import { SHARE_SOURCES } from "@/lib/validation/share-link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import type { ResultsMeta } from "../types";
import CompareQuestion from "./compare-question";

type By = (typeof COMPARE_BY)[number];
interface Side {
  value: string;
  dateFrom: string;
  dateTo: string;
}

interface CompareTabProps {
  meta: ResultsMeta;
  lang: string;
  body: Record<string, unknown>;
}

const empty: Side = { value: "", dateFrom: "", dateTo: "" };

export default function CompareTab({ meta, lang, body }: CompareTabProps) {
  const t = useTranslations("results.compare");
  const tr = useTranslations("responses");
  const ts = useTranslations("share.sources");
  const format = useFormatter();
  const [by, setBy] = useState<By>("region");
  const [a, setA] = useState<Side>({ ...empty, value: meta.regions[0]?.id ?? "" });
  const [b, setB] = useState<Side>({ ...empty, value: meta.regions[1]?.id ?? "" });

  const options: Record<Exclude<By, "period">, { value: string; label: string }[]> = {
    region: meta.regions.map((r) => ({ value: r.id, label: r.name })),
    customerType: ["prepaid", "postpaid"].map((c) => ({ value: c, label: tr(`customerTypes.${c}`) })),
    source: SHARE_SOURCES.map((s) => ({ value: s, label: ts(s) })),
    version: meta.versions.map((v) => ({ value: v.id, label: t("version", { n: v.versionNo }) })),
  };
  const ready = by === "period" ? Boolean(a.dateFrom && a.dateTo && b.dateFrom && b.dateTo) : Boolean(a.value && b.value);

  const { data, isFetching, error } = useQuery({
    queryKey: ["compare", meta.surveyId, by, a, b, JSON.stringify(body), lang],
    queryFn: () =>
      api<{ data: CompareResult }>(`/api/surveys/${meta.surveyId}/results/compare`, {
        method: "POST",
        body: { by, a: { value: a.value || undefined, dateFrom: a.dateFrom || undefined, dateTo: a.dateTo || undefined }, b: { value: b.value || undefined, dateFrom: b.dateFrom || undefined, dateTo: b.dateTo || undefined }, filters: body, language: lang },
      }).then((r) => r.data),
    enabled: ready,
    placeholderData: keepPreviousData,
  });

  const sidePicker = (side: Side, set: (s: Side) => void, label: string) =>
    by === "period" ? (
      <div className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
        {label}
        <div className="flex items-center gap-2">
          <Input type="date" className="h-9" aria-label={`${label} ${t("from")}`} value={side.dateFrom} onChange={(e) => set({ ...side, dateFrom: e.target.value })} />
          <span>–</span>
          <Input type="date" className="h-9" aria-label={`${label} ${t("to")}`} value={side.dateTo} onChange={(e) => set({ ...side, dateTo: e.target.value })} />
        </div>
      </div>
    ) : (
      <label className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
        {label}
        <OptionSelect size="sm" value={side.value} onChange={(v) => set({ ...side, value: v })} options={options[by]} ariaLabel={label} />
      </label>
    );

  return (
    <div className="space-y-6">
      <ComponentCard>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1 text-xs text-gray-500 dark:text-gray-400">
            {t("by")}
            <OptionSelect
              size="sm"
              value={by}
              onChange={(v) => {
                setBy(v as By);
                setA(empty);
                setB(empty);
              }}
              options={COMPARE_BY.map((x) => ({ value: x, label: t(`byOptions.${x}`) }))}
              ariaLabel={t("by")}
            />
          </label>
          {sidePicker(a, setA, t("groupA"))}
          {sidePicker(b, setB, t("groupB"))}
        </div>
        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">{t("noSignificance")}</p>
      </ComponentCard>

      {!ready ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">{t("pickBoth")}</p>
      ) : error ? (
        <p className="text-sm text-red-600">{error instanceof Error ? error.message : String(error)}</p>
      ) : !data ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <div className={isFetching ? "space-y-6 opacity-70" : "space-y-6"}>
          <p className="text-sm text-gray-700 dark:text-gray-300">
            {t("header", { a: data.a.label, na: format.number(data.a.completed), b: data.b.label, nb: format.number(data.b.completed) })}
          </p>
          <div className="grid grid-cols-1 gap-6">
            {data.a.questions.map((qa) => {
              const qb = data.b.questions.find((x) => x.key === qa.key);
              return qb ? <CompareQuestion key={qa.key} a={qa} b={qb} labelA={data.a.label} labelB={data.b.label} /> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
