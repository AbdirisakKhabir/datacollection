"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { DownloadIcon, PlusIcon, TimeIcon } from "@/icons";
import { ApiError, api } from "@/lib/api-client";
import { useCan } from "@/lib/can";
import { useFieldError } from "@/lib/use-field-error";
import type { ReportSection } from "@/lib/validation/report";
import type { ReportData } from "@/server/services/report-data";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import ReportDocument from "../document";
import ScheduleDialog from "../schedule-dialog";
import type { ReportRow, UserOption } from "../types";
import { useGenerate } from "../use-generate";
import AddSection from "./add-section";
import SectionsList, { type BuilderSection } from "./sections-list";
import type { BuilderSurvey } from "./types";

interface ReportBuilderProps {
  surveys: BuilderSurvey[];
  initial: ReportRow | null;
  preset: { surveyId?: string; question?: string; crosstab?: string };
  users: UserOption[];
  isAdmin: boolean;
}

const RANGES = ["surveyToDate", "last7", "last30", "thisMonth", "lastMonth", "today", "custom"] as const;
const uid = () => Math.random().toString(36).slice(2, 10);

function qLabel(s: BuilderSurvey, key: string, lang: string) {
  const q = s.questions.find((x) => x.key === key);
  return q ? q.texts[lang] || q.texts[s.defaultLanguage] || key : key;
}

/** The default sections of a new report for a survey. */
function defaultSections(s: BuilderSurvey, lang: string, t: (k: string, p?: Record<string, string>) => string, only?: string): BuilderSection[] {
  const fixed = (type: ReportSection["type"]): BuilderSection => ({ id: uid(), type, enabled: true, label: t(`sectionTypes.${type}`) });
  return [
    fixed("cover"),
    fixed("summary"),
    fixed("overTime"),
    fixed("byRegion"),
    fixed("bySource"),
    ...s.questions.filter((q) => !q.removed).map((q, i): BuilderSection => ({ id: uid(), type: "question", questionKey: q.key, enabled: !only || only === q.key, label: `${i + 1}. ${qLabel(s, q.key, lang)}` })),
    fixed("method"),
  ];
}

/** Label of a stored section (when opening a saved report). */
function labelOf(s: BuilderSurvey, sec: ReportSection, lang: string, t: (k: string, p?: Record<string, string>) => string) {
  if (sec.type === "question") return qLabel(s, sec.questionKey ?? "", lang);
  if (sec.type === "crosstab") return t("crosstabLabel", { row: qLabel(s, sec.questionKey ?? "", lang), column: sec.column?.startsWith("q:") ? qLabel(s, sec.column.slice(2), lang) : (sec.column ?? "").replace("field:", "") });
  if (sec.type === "comparison") return t("sectionTypes.comparison");
  if (sec.type === "texts") return sec.questionKey ? t("textsOf", { question: qLabel(s, sec.questionKey, lang) }) : t("textsAll");
  return t(`sectionTypes.${sec.type}`);
}

/** Report builder: settings and sections on the left, live A4 preview on the right (spec §9.1). */
export default function ReportBuilder({ surveys, initial, preset, users, isAdmin }: ReportBuilderProps) {
  const t = useTranslations("reports.builder");
  const tu = useTranslations("reports.ui");
  const tr = useTranslations("responses");
  const toast = useToast();
  const router = useRouter();
  const can = useCan();
  const fieldError = useFieldError();
  const canExport = can("reports.export");
  const tt = (k: string, p?: Record<string, string>) => t(k as never, p as never);

  const startSurvey = surveys.find((s) => s.id === (initial?.surveyId ?? preset.surveyId)) ?? surveys[0];
  const [reportId, setReportId] = useState(initial?.id ?? null);
  const [surveyId, setSurveyId] = useState(startSurvey?.id ?? "");
  const survey = surveys.find((s) => s.id === surveyId);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? "");
  // Labels in the survey's one language (the one its questions are written in).
  const language = survey?.defaultLanguage ?? startSurvey?.defaultLanguage ?? "en";
  const f = (initial?.filters ?? {}) as Record<string, unknown>;
  const [range, setRange] = useState<string>((f.relativeRange as string) ?? (f.dateFrom || f.dateTo ? "custom" : "surveyToDate"));
  const [dateFrom, setDateFrom] = useState(typeof f.dateFrom === "string" ? f.dateFrom.slice(0, 10) : "");
  const [dateTo, setDateTo] = useState(typeof f.dateTo === "string" ? f.dateTo.slice(0, 10) : "");
  const [regionId, setRegionId] = useState(((f.regionIds as string[]) ?? [])[0] ?? "");
  const [customerType, setCustomerType] = useState((f.customerType as string) ?? "");
  const [excludeFlagged, setExcludeFlagged] = useState(Boolean(f.excludeFlagged));
  const [isShared, setIsShared] = useState(initial?.isShared ?? false);
  const [sections, setSections] = useState<BuilderSection[]>(() => {
    if (!startSurvey) return [];
    if (initial) return initial.sections.map((s) => ({ ...s, enabled: true, label: labelOf(startSurvey, s, initial.language, tt), removable: ["crosstab", "comparison", "texts"].includes(s.type) }));
    const list = defaultSections(startSurvey, startSurvey.defaultLanguage, tt, preset.question);
    if (preset.crosstab) {
      const [row, col] = preset.crosstab.split("|");
      list.splice(list.length - 1, 0, { id: uid(), type: "crosstab", questionKey: row, column: col, enabled: true, removable: true, label: labelOf(startSurvey, { id: "", type: "crosstab", questionKey: row, column: col }, startSurvey.defaultLanguage, tt) });
    }
    return list;
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  // A stable object: a new one on every render would make the dialog reset what the user typed.
  const scheduleTarget = useMemo(() => (scheduling && reportId ? { reportId } : null), [scheduling, reportId]);
  const { generate, busy } = useGenerate();

  const changeSurvey = (id: string) => {
    const s = surveys.find((x) => x.id === id);
    if (!s) return;
    setSurveyId(id);
    setRegionId("");
    setSections(defaultSections(s, s.defaultLanguage, tt));
  };

  const body = useMemo(
    () => ({
      title: title.trim() || t("untitled"),
      subtitle: subtitle.trim() || null,
      surveyId,
      language,
      isShared,
      filters: {
        relativeRange: range !== "custom" && range !== "surveyToDate" ? range : undefined,
        dateFrom: range === "custom" && dateFrom ? `${dateFrom}T00:00:00+03:00` : undefined,
        dateTo: range === "custom" && dateTo ? `${dateTo}T00:00:00+03:00` : undefined,
        regionIds: regionId ? [regionId] : [],
        customerType: customerType || undefined,
        excludeFlagged,
      },
      sections: sections.filter((s) => s.enabled).map(({ id, type, questionKey, column, compare, comment }) => ({ id, type, questionKey, column, compare, comment: comment?.trim() || undefined })),
    }),
    [title, subtitle, surveyId, language, isShared, range, dateFrom, dateTo, regionId, customerType, excludeFlagged, sections, t],
  );

  // Preview: refresh shortly after the last change.
  const [previewBody, setPreviewBody] = useState(body);
  useEffect(() => {
    const id = setTimeout(() => setPreviewBody(body), 600);
    return () => clearTimeout(id);
  }, [body]);
  const preview = useQuery({
    queryKey: ["report-preview", JSON.stringify(previewBody)],
    queryFn: () => api<{ data: ReportData }>("/api/reports/preview", { method: "POST", body: previewBody }).then((r) => r.data),
    enabled: Boolean(surveyId),
    placeholderData: (prev) => prev,
  });

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const payload = { ...body, title: title.trim() };
      const res = reportId
        ? await api<{ data: ReportRow }>(`/api/reports/${reportId}`, { method: "PATCH", body: payload })
        : await api<{ data: ReportRow }>("/api/reports", { method: "POST", body: payload });
      toast.success(t("saved"));
      if (!reportId) {
        setReportId(res.data.id);
        router.replace(`/reports/${res.data.id}`);
      }
      return res.data.id;
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e instanceof Error ? e.message : String(e));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const download = async (format: "PDF" | "XLSX") => {
    const id = await save();
    if (id) await generate(id, format);
  };

  if (!survey) return <p className="text-sm text-gray-500">{t("noSurveys")}</p>;
  const err = (k: string) => fieldError(errors[k] ? { message: errors[k][0] } : undefined);

  return (
    <>
      <PageBreadcrumb
        pageTitle={reportId ? title || t("untitled") : t("newTitle")}
        items={[{ label: tu("title"), href: "/reports" }]}
        actions={
          canExport && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={Boolean(busy) || saving} onClick={() => download("PDF")}>
                {busy === "PDF" ? <Spinner className="size-4" /> : <DownloadIcon className="size-4" />}
                {busy === "PDF" ? t("preparingPdf") : t("downloadPdf")}
              </Button>
              <Button variant="outline" disabled={Boolean(busy) || saving} onClick={() => download("XLSX")}>
                {busy === "XLSX" ? <Spinner className="size-4" /> : <DownloadIcon className="size-4" />}
                {busy === "XLSX" ? t("preparingExcel") : t("downloadExcel")}
              </Button>
              <Button variant="outline" disabled={saving} onClick={async () => (reportId || (await save())) && setScheduling(true)}>
                <TimeIcon className="size-4" />
                {t("schedule")}
              </Button>
              <Button onClick={save} disabled={saving}>
                {t("save")}
              </Button>
            </div>
          )
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-6">
          <ComponentCard title={t("settings")}>
            <div className="space-y-4">
              <Field data-invalid={Boolean(errors.title)}>
                <FieldLabel htmlFor="rep-title">{t("title")}</FieldLabel>
                <Input id="rep-title" value={title} maxLength={150} placeholder={t("titlePlaceholder")} onChange={(e) => setTitle(e.target.value)} />
                <FieldError errors={err("title")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="rep-subtitle">{t("subtitle")}</FieldLabel>
                <Input id="rep-subtitle" value={subtitle} maxLength={200} onChange={(e) => setSubtitle(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="rep-survey">{t("survey")}</FieldLabel>
                <OptionSelect id="rep-survey" value={surveyId} onChange={changeSurvey} options={surveys.map((s) => ({ value: s.id, label: `${s.code} ${s.title}` }))} />
              </Field>
              <Field>
                <FieldLabel htmlFor="rep-range">{t("dates")}</FieldLabel>
                <OptionSelect id="rep-range" value={range} onChange={setRange} options={RANGES.map((r) => ({ value: r, label: t(`ranges.${r}`) }))} />
              </Field>
              {range === "custom" && (
                <div className="grid grid-cols-2 gap-3">
                  <Input type="date" aria-label={t("from")} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                  <Input type="date" aria-label={t("to")} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                </div>
              )}
              <p className="text-xs text-gray-500 dark:text-gray-400">{range === "custom" ? t("fixedHint") : t("relativeHint")}</p>
              <div className="grid grid-cols-2 gap-3">
                <OptionSelect value={regionId} onChange={setRegionId} allLabel={t("allRegions")} options={survey.regions.map((r) => ({ value: r.id, label: r.name }))} ariaLabel={t("region")} />
                <OptionSelect value={customerType} onChange={setCustomerType} allLabel={t("allCustomers")} options={["prepaid", "postpaid"].map((c) => ({ value: c, label: tr(`customerTypes.${c}`) }))} ariaLabel={t("customerType")} />
              </div>
              <label className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
                {t("excludeFlagged")}
                <Switch checked={excludeFlagged} onCheckedChange={setExcludeFlagged} />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
                {t("shared")}
                <Switch checked={isShared} onCheckedChange={setIsShared} />
              </label>
            </div>
          </ComponentCard>
          <ComponentCard
            title={t("sections")}
            desc={t("sectionsDesc")}
            action={
              <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                <PlusIcon className="size-4" />
                {t("addSection")}
              </Button>
            }
          >
            <SectionsList sections={sections} onChange={setSections} />
          </ComponentCard>
        </div>
        <div className="min-w-0">
          <div className="sticky top-4 rounded-2xl border border-gray-200 bg-gray-100 p-4 dark:border-gray-800 dark:bg-white/3">
            <p className="mb-3 text-xs font-medium tracking-wide text-gray-500 uppercase">{t("preview")}</p>
            <div className="mx-auto max-h-[80vh] max-w-3xl overflow-y-auto rounded-md bg-white p-8 shadow-theme-md custom-scrollbar">
              {preview.error ? (
                <p className="text-sm text-red-600">{preview.error instanceof Error ? preview.error.message : String(preview.error)}</p>
              ) : preview.data ? (
                <div className={preview.isFetching ? "opacity-70 transition-opacity" : undefined}>
                  <ReportDocument data={preview.data} />
                </div>
              ) : (
                <Skeleton className="h-96" />
              )}
            </div>
          </div>
        </div>
      </div>
      <AddSection open={adding} survey={survey} language={language} onClose={() => setAdding(false)} onAdd={(s) => setSections((list) => [...list.slice(0, -1), s, ...list.slice(-1)])} />
      <ScheduleDialog target={scheduleTarget} users={users} canEmailExternal={isAdmin} onClose={() => setScheduling(false)} onSaved={() => setScheduling(false)} />
    </>
  );
}
