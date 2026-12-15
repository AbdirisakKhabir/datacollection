"use client";

import ExportButton from "@/components/common/export-button";
import ComponentCard from "@/components/common/component-card";
import DataPagination from "@/components/common/data-pagination";
import OptionSelect from "@/components/common/option-select";
import type { Paginated } from "@/components/admin/users/types";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Link } from "@/i18n/navigation";
import { DownloadIcon, SearchIcon, XIcon } from "@/icons";
import { api, toQuery } from "@/lib/api-client";
import { TEXT_RESULT_TYPES, type TextAnswer } from "@/lib/analytics-types";
import { cn } from "@/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { ResultsMeta } from "../types";

interface TextTabProps {
  meta: ResultsMeta;
  lang: string;
  query: string;
  questionKey: string;
  other: boolean;
  onPick: (patch: { textKey?: string; other?: string }) => void;
}

/** Text answers (and "Other" answers): list, search, top words (spec §8). */
export default function TextTab({ meta, lang, query, questionKey, other, onPick }: TextTabProps) {
  const t = useTranslations("results.text");
  const format = useFormatter();
  const choices = [
    ...meta.questions.filter((q) => TEXT_RESULT_TYPES.includes(q.type)).map((q) => ({ value: q.key, label: q.texts[lang] || q.texts[meta.defaultLanguage] || q.key })),
    ...meta.questions.filter((q) => q.hasOther).map((q) => ({ value: `${q.key}|other`, label: t("otherOf", { question: q.texts[lang] || q.texts[meta.defaultLanguage] || q.key }) })),
  ];
  const selected = questionKey ? `${questionKey}${other ? "|other" : ""}` : (choices[0]?.value ?? "");
  const [key, otherFlag] = selected.split("|");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [word, setWord] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const extra = toQuery({ search: debounced, word, page: page > 1 ? page : undefined, other: otherFlag ? "1" : undefined }).replace(/^\?/, "");
  const q = `${query}${query && extra ? "&" : query ? "" : extra ? "?" : ""}${extra}`;
  const base = `/api/surveys/${meta.surveyId}/results/text/${encodeURIComponent(key ?? "")}`;
  const list = useQuery({ queryKey: ["texts", base, q], queryFn: () => api<Paginated<TextAnswer>>(`${base}${q}`), enabled: Boolean(key), placeholderData: keepPreviousData });
  const wordsQuery = `${query}${query ? "&" : "?"}${toQuery({ search: debounced, other: otherFlag ? "1" : undefined }).replace(/^\?/, "")}`;
  const words = useQuery({ queryKey: ["words", base, wordsQuery], queryFn: () => api<{ data: { word: string; count: number }[] }>(`${base}/words${wordsQuery}`).then((r) => r.data), enabled: Boolean(key) });

  if (!choices.length) return <p className="text-sm text-gray-500 dark:text-gray-400">{t("noTextQuestions")}</p>;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <ComponentCard
          title={t("answers")}
          desc={list.data ? t("count", { count: list.data.meta.total }) : undefined}
          bodyClassName="p-0 sm:p-0"
          action={
            meta.canExport && (
              <ExportButton url={`${base}/export${q}`} size="sm">
                <DownloadIcon className="size-4" />
                {t("excel")}
              </ExportButton>
            )
          }
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 p-4 sm:px-6 dark:border-gray-800">
            <OptionSelect
              size="sm"
              className="w-72"
              value={selected}
              onChange={(v) => {
                const [k, o] = v.split("|");
                onPick({ textKey: k, other: o ? "1" : undefined });
                setWord("");
                setPage(1);
              }}
              options={choices}
              ariaLabel={t("question")}
            />
            <InputGroup className="w-64">
              <InputGroupAddon align="inline-start">
                <SearchIcon className="size-4 text-gray-500" />
              </InputGroupAddon>
              <InputGroupInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search")} aria-label={t("search")} />
            </InputGroup>
            {word && (
              <button type="button" onClick={() => setWord("")} className="flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                “{word}” <XIcon className="size-3" />
              </button>
            )}
          </div>
          <ul className={cn("divide-y divide-gray-100 dark:divide-gray-800", list.isFetching && "opacity-70")}>
            {(list.data?.data ?? []).map((a) => (
              <li key={a.responseId + a.at} className="px-4 py-3 sm:px-6">
                <p className="text-sm text-gray-800 dark:text-white/90">{a.text}</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {meta.canViewResponses ? (
                    <Link href={`/responses/${a.responseId}`} className="font-mono text-brand-500 hover:text-brand-600 dark:text-brand-400">
                      {a.ref}
                    </Link>
                  ) : (
                    <span className="font-mono">{a.ref}</span>
                  )}
                  {" · "}
                  {a.region ?? "—"} · {format.dateTime(new Date(a.at), { dateStyle: "medium" })}
                </p>
              </li>
            ))}
            {list.data && list.data.data.length === 0 && <li className="px-6 py-12 text-center text-sm text-gray-500">{t("empty")}</li>}
          </ul>
          {list.data && <DataPagination {...list.data.meta} onPageChange={setPage} />}
        </ComponentCard>
      </div>
      <ComponentCard title={t("topWords")} desc={t("topWordsDesc")}>
        {words.data?.length ? (
          <ol className="space-y-1">
            {words.data.map((w, i) => (
              <li key={w.word}>
                <button
                  type="button"
                  onClick={() => {
                    setWord(word === w.word ? "" : w.word);
                    setPage(1);
                  }}
                  className={cn("flex w-full items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-gray-50 dark:hover:bg-white/5", word === w.word && "bg-brand-50 text-brand-600 dark:bg-brand-500/15")}
                >
                  <span className="text-gray-700 dark:text-gray-300">
                    <span className="me-2 text-xs text-gray-400">{i + 1}.</span>
                    {w.word}
                  </span>
                  <span className="text-gray-500 tabular-nums">{w.count}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400">{t("noWords")}</p>
        )}
      </ComponentCard>
    </div>
  );
}
