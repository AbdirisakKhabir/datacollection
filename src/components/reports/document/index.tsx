"use client";

import HorizontalBars from "@/components/charts/horizontal-bars";
import { BRAND } from "@/components/charts/palette";
import TrendLine from "@/components/charts/trend-line";
import CompareQuestion from "@/components/results/compare-tab/compare-question";
import CrosstabTable from "@/components/results/crosstab-tab/crosstab-table";
import QuestionChart from "@/components/results/question/question-chart";
import QuestionStats from "@/components/results/question/question-stats";
import QuestionTable from "@/components/results/question/question-table";
import ScoreBadge from "@/components/results/question/score-badge";
import { formatDuration } from "@/components/responses/status-badge";
import { TEXT_RESULT_TYPES } from "@/lib/analytics-types";
import type { ReportSection } from "@/lib/validation/report";
import type { ReportData } from "@/server/services/report-data";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import CommentBox from "./comment";

/** Section wrapper: never split across pages. */
function Block({ title, children, comment }: { title?: React.ReactNode; children: React.ReactNode; comment?: string }) {
  return (
    <section className="mb-8 break-inside-avoid">
      {title && <h2 className="mb-3 border-b-2 border-status-live pb-1.5 text-lg font-semibold text-gray-900">{title}</h2>}
      {children}
      <CommentBox text={comment} />
    </section>
  );
}

function Kpi({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-200 p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-gray-900">{value}</p>
    </div>
  );
}

/**
 * The report as A4 content: the same components as the results page, so
 * the PDF matches the screen. Used by the builder preview and the print page.
 */
export default function ReportDocument({ data, print = false }: { data: ReportData; print?: boolean }) {
  const t = useTranslations("reports.doc");
  const ts = useTranslations("share.sources");
  const tc = useTranslations("responses.channels");
  const format = useFormatter();
  const sourceLabel = (s: string) => (ts.has(s) ? ts(s) : tc.has(s) ? tc(s) : s);
  const s = data.summary;
  const byKey = new Map(data.questions.map((q) => [q.key, q]));

  const render = (sec: ReportSection) => {
    switch (sec.type) {
      case "cover":
        return (
          <section key={sec.id} className="flex min-h-[250mm] flex-col justify-between break-after-page print:min-h-[250mm]">
            <div className="h-3 rounded-full bg-status-live" />
            <div className="space-y-6 text-center">
              <Image src="/api/branding/logo" alt="Telesom" width={390} height={215} unoptimized className="mx-auto h-24 w-auto" />
              <div>
                <h1 className="text-4xl leading-tight font-bold text-gray-900">{data.title}</h1>
                {data.subtitle && <p className="mt-2 text-xl text-gray-600">{data.subtitle}</p>}
              </div>
              <dl className="space-y-1 text-base text-gray-700">
                <div>
                  <dt className="inline font-medium">{t("survey")}: </dt>
                  <dd className="inline">
                    {data.survey.code} {data.survey.title}
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t("period")}: </dt>
                  <dd className="inline">{data.rangeText}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">{t("filters")}: </dt>
                  <dd className="inline">{data.filtersText}</dd>
                </div>
              </dl>
              <div className="mx-auto max-w-xl text-start">
                <CommentBox text={sec.comment} />
              </div>
            </div>
            <div className="space-y-1 text-center text-sm text-gray-600">
              <p>{t("preparedBy", { name: data.preparedBy })}</p>
              <p>{t("generated", { date: format.dateTime(new Date(data.generatedAt), { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Mogadishu" }) })}</p>
              <div className="mt-4 h-3 rounded-full bg-status-live" />
            </div>
          </section>
        );
      case "summary":
        return (
          <Block key={sec.id} title={t("summary")} comment={sec.comment}>
            <div className="grid grid-cols-4 gap-3">
              <Kpi label={t("completed")} value={format.number(s.completed)} />
              <Kpi label={t("completionRate")} value={s.completionRate == null ? "–" : `${s.completionRate}%`} />
              <Kpi label={t("medianTime")} value={formatDuration(s.medianSeconds)} />
              <Kpi label={t("flagged")} value={format.number(s.flagged)} />
            </div>
            {(s.nps || s.csat) && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {s.nps && <Kpi label={t("nps", { n: s.nps.n })} value={<ScoreBadge kind="nps" value={s.nps.score} />} />}
                {s.csat && <Kpi label={t("csat", { n: s.csat.n })} value={<ScoreBadge kind="csat" value={s.csat.value} />} />}
              </div>
            )}
            {s.findings.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-1 text-sm font-semibold text-gray-900">{t("findings")}</h3>
                <ul className="list-disc space-y-0.5 ps-5 text-sm text-gray-700">
                  {s.findings.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </Block>
        );
      case "overTime":
        return (
          <Block key={sec.id} title={t(s.overTimeUnit === "week" ? "overTimeWeekly" : "overTime")} comment={sec.comment}>
            <TrendLine data={s.overTime} height={220} />
          </Block>
        );
      case "byRegion":
        return (
          <Block key={sec.id} title={t("byRegion")} comment={sec.comment}>
            <HorizontalBars data={s.byRegion.map((r) => ({ label: r.label === "—" ? t("notGiven") : r.label, count: r.count, pct: s.completed ? Math.round((r.count / s.completed) * 1000) / 10 : null }))} />
          </Block>
        );
      case "bySource":
        return (
          <Block key={sec.id} title={t("bySource")} comment={sec.comment}>
            <HorizontalBars color={BRAND.blue} data={s.bySource.map((r) => ({ label: sourceLabel(r.label), count: r.count, pct: s.completed ? Math.round((r.count / s.completed) * 1000) / 10 : null }))} />
          </Block>
        );
      case "question": {
        const q = sec.questionKey ? byKey.get(sec.questionKey) : undefined;
        if (!q) return null;
        return (
          <Block key={sec.id} title={`${q.no}. ${q.text}`} comment={sec.comment}>
            <p className="mb-3 text-xs text-gray-500">
              {t("answered", { answered: q.answered, skipped: q.skipped })}
              {q.smallSample && q.answered > 0 ? ` · ${t("smallSample")}` : ""}
            </p>
            {TEXT_RESULT_TYPES.includes(q.type) ? (
              <ul className="space-y-1.5 text-sm text-gray-700">
                {(q.latestTexts ?? []).map((x) => (
                  <li key={x.responseId + x.at}>“{x.text}”</li>
                ))}
              </ul>
            ) : (
              <div className="space-y-3">
                <QuestionStats q={q} />
                <QuestionChart q={q} />
                <QuestionTable q={q} />
              </div>
            )}
          </Block>
        );
      }
      case "crosstab": {
        const x = data.crosstabs[sec.id];
        if (!x) return null;
        return (
          <Block key={sec.id} title={`${x.rowText} × ${x.columnLabel}`} comment={sec.comment}>
            <CrosstabTable x={x} mode="column" />
          </Block>
        );
      }
      case "comparison": {
        const c = data.comparisons[sec.id];
        if (!c) return null;
        return (
          <section key={sec.id} className="mb-8">
            <h2 className="mb-3 border-b-2 border-status-live pb-1.5 text-lg font-semibold text-gray-900 break-after-avoid">
              {t("comparison", { a: c.a.label, b: c.b.label })}
            </h2>
            <div className="space-y-4">
              {c.a.questions.map((qa) => {
                const qb = c.b.questions.find((x) => x.key === qa.key);
                return qb ? (
                  <div key={qa.key} className="break-inside-avoid">
                    <CompareQuestion a={qa} b={qb} labelA={c.a.label} labelB={c.b.label} />
                  </div>
                ) : null;
              })}
            </div>
            <CommentBox text={sec.comment} />
          </section>
        );
      }
      case "texts":
        return (
          <Block key={sec.id} title={t("texts")} comment={sec.comment}>
            {Object.entries(data.texts).map(([key, rows]) => (
              <div key={key} className="mb-4 break-inside-avoid">
                <h3 className="mb-1 text-sm font-semibold text-gray-900">{byKey.get(key)?.text ?? key}</h3>
                {rows.length ? (
                  <ul className="space-y-1 text-sm text-gray-700">
                    {rows.map((r) => (
                      <li key={r.ref}>
                        “{r.text}” <span className="text-xs text-gray-400">{r.ref}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-gray-500">{t("noTexts")}</p>
                )}
              </div>
            ))}
          </Block>
        );
      case "method":
        return (
          <Block key={sec.id} title={t("method")} comment={sec.comment}>
            <ul className="list-disc space-y-1 ps-5 text-sm text-gray-700">
              <li>{t("methodDates", { start: data.survey.startAt ? format.dateTime(new Date(data.survey.startAt), { dateStyle: "long" }) : "–", end: data.survey.endAt ? format.dateTime(new Date(data.survey.endAt), { dateStyle: "long" }) : t("open") })}</li>
              <li>{t("methodChannels", { channels: data.survey.channels.map((c) => (tc.has(c) ? tc(c) : c)).join(", ") })}</li>
              <li>{t("methodCount", { completed: format.number(s.completed), started: format.number(s.started), period: data.rangeText })}</li>
              <li>{t("methodRules")}</li>
              <li>{t("methodFilters", { filters: data.filtersText })}</li>
            </ul>
          </Block>
        );
    }
  };

  return (
    <article className={print ? "bg-white font-outfit text-gray-900" : "bg-white text-gray-900"} data-report-ready>
      {data.sections.map(render)}
    </article>
  );
}
