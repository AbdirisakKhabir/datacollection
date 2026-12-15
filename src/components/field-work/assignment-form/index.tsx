"use client";

import ComponentCard from "@/components/common/component-card";
import OptionSelect from "@/components/common/option-select";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { ApiError, api } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { splitTarget } from "@/server/quality/field-checks";
import FieldMap from "../map";
import type { Option, SurveyOption } from "../common/types";

export interface AssignmentFormValues {
  id?: string;
  surveyId: string;
  agentIds: string[];
  regionId: string;
  districtId?: string | null;
  areaName: string;
  areaLat: number | null;
  areaLng: number | null;
  areaRadiusM: number;
  target: number;
  startDate: string;
  endDate: string;
  gpsMode: "OFF" | "OPTIONAL" | "REQUIRED";
  instructions: string;
}

interface Props {
  surveys: SurveyOption[];
  agents: (Option & { email: string })[];
  regions: Option[];
  /** Active districts (Settings › Regions); optional on an assignment. */
  districts?: (Option & { parentId: string | null })[];
  initial?: AssignmentFormValues;
  /** Settings › Field app › default GPS mode for new assignments. */
  defaultGpsMode?: AssignmentFormValues["gpsMode"];
}

const today = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);

/** New or edit assignment: survey, agents, split target, region, area on the map, dates, GPS, instructions (spec §12.2). */
export default function AssignmentForm({ surveys, agents, regions, districts = [], initial, defaultGpsMode = "REQUIRED" }: Props) {
  const t = useTranslations("fieldWork.form");
  const tc = useTranslations("common");
  const toast = useToast();
  const router = useRouter();
  const fieldError = useFieldError();
  const editing = Boolean(initial?.id);
  const [v, setV] = useState<AssignmentFormValues>(
    initial ?? { surveyId: "", agentIds: [], regionId: "", areaName: "", areaLat: null, areaLng: null, areaRadiusM: 2000, target: 50, startDate: today(), endDate: today(), gpsMode: defaultGpsMode, instructions: "" },
  );
  const [split, setSplit] = useState<"equal" | "manual">("equal");
  const [manual, setManual] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<AssignmentFormValues>) => setV((x) => ({ ...x, ...patch }));
  const survey = surveys.find((s) => s.id === v.surveyId);
  const regionOptions = survey?.regionIds ? regions.filter((r) => survey.regionIds!.includes(r.id)) : regions;
  const equal = useMemo(() => splitTarget(v.target, Math.max(1, v.agentIds.length)), [v.target, v.agentIds.length]);
  const outsideSchedule =
    survey && ((survey.startAt && v.startDate < survey.startAt.slice(0, 10)) || (survey.endAt && v.endDate > survey.endAt.slice(0, 10)));

  const save = async () => {
    setSaving(true);
    setErrors({});
    const area = v.areaLat != null && v.areaLng != null ? { areaLat: v.areaLat, areaLng: v.areaLng, areaRadiusM: v.areaRadiusM } : { areaLat: null, areaLng: null, areaRadiusM: null };
    try {
      if (editing) {
        await api(`/api/field-assignments/${initial!.id}`, {
          method: "PATCH",
          body: { agentId: v.agentIds[0], districtId: v.districtId ?? null, target: v.target, areaName: v.areaName, ...area, startDate: v.startDate, endDate: v.endDate, gpsMode: v.gpsMode, instructions: v.instructions },
        });
        toast.success(t("saved"));
        router.push(`/field-assignments/${initial!.id}`);
      } else {
        const res = await api<{ data: { ids: string[] } }>("/api/field-assignments", {
          method: "POST",
          body: {
            surveyId: v.surveyId,
            agentIds: v.agentIds,
            target: v.target,
            ...(split === "manual" && v.agentIds.length > 1 ? { targets: v.agentIds.map((id) => manual[id] ?? 0) } : {}),
            regionId: v.regionId,
            districtId: v.districtId || null,
            areaName: v.areaName,
            ...area,
            startDate: v.startDate,
            endDate: v.endDate,
            gpsMode: v.gpsMode,
            instructions: v.instructions,
          },
        });
        toast.success(t("created", { count: res.data.ids.length }));
        router.push(res.data.ids.length === 1 ? `/field-assignments/${res.data.ids[0]}` : "/field-assignments");
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e instanceof Error ? e.message : tc("genericError"));
    } finally {
      setSaving(false);
    }
  };
  const err = (k: string) => fieldError(errors[k] ? { message: errors[k][0] } : undefined);
  const shownAgents = agents.filter((a) => !search || `${a.name} ${a.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <PageBreadcrumb pageTitle={editing ? t("editTitle") : t("newTitle")} items={[{ label: t("crumb"), href: "/field-assignments" }]} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ComponentCard title={t("work")}>
          <div className="space-y-5">
            <Field data-invalid={Boolean(errors.surveyId)}>
              <FieldLabel htmlFor="fa-survey">{t("survey")}</FieldLabel>
              <OptionSelect id="fa-survey" value={v.surveyId} disabled={editing} onChange={(id) => set({ surveyId: id, regionId: "" })} options={surveys.map((s) => ({ value: s.id, label: `${s.code} ${s.title}` }))} placeholder={t("surveyPlaceholder")} />
              <FieldDescription>{t("surveyHint")}</FieldDescription>
              <FieldError errors={err("surveyId")} />
            </Field>
            <Field data-invalid={Boolean(errors.agentIds)}>
              <FieldLabel htmlFor="fa-agent-search">{editing ? t("agent") : t("agents")}</FieldLabel>
              <Input id="fa-agent-search" placeholder={t("searchAgents")} value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2 custom-scrollbar dark:border-gray-800">
                {shownAgents.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5">
                    <Checkbox
                      id={`fa-agent-${a.id}`}
                      aria-label={a.name}
                      checked={v.agentIds.includes(a.id)}
                      onCheckedChange={(on) => set({ agentIds: editing ? (on ? [a.id] : []) : on ? [...v.agentIds, a.id] : v.agentIds.filter((x) => x !== a.id) })}
                    />
                    <span>{a.name}</span>
                    <span className="truncate text-xs text-gray-500">{a.email}</span>
                  </label>
                ))}
              </div>
              <FieldError errors={err("agentIds")} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field data-invalid={Boolean(errors.target)}>
                <FieldLabel htmlFor="fa-target">{v.agentIds.length > 1 ? t("totalTarget") : t("target")}</FieldLabel>
                <Input id="fa-target" type="number" min={1} value={v.target} onChange={(e) => set({ target: Number(e.target.value) || 0 })} />
                <FieldError errors={err("target")} />
              </Field>
              <Field data-invalid={Boolean(errors.regionId)}>
                <FieldLabel htmlFor="fa-region">{t("region")}</FieldLabel>
                <OptionSelect id="fa-region" value={v.regionId} disabled={editing} onChange={(id) => set({ regionId: id, districtId: null })} options={regionOptions.map((r) => ({ value: r.id, label: r.name }))} placeholder={t("regionPlaceholder")} />
                <FieldError errors={err("regionId")} />
              </Field>
              {districts.some((d) => d.parentId === v.regionId) && (
                <Field data-invalid={Boolean(errors.districtId)}>
                  <FieldLabel htmlFor="fa-district">{t("district")}</FieldLabel>
                  <OptionSelect id="fa-district" value={v.districtId ?? ""} onChange={(id) => set({ districtId: id || null })} options={districts.filter((d) => d.parentId === v.regionId).map((d) => ({ value: d.id, label: d.name }))} allLabel={t("noDistrict")} ariaLabel={t("district")} />
                  <FieldError errors={err("districtId")} />
                </Field>
              )}
            </div>
            {!editing && v.agentIds.length > 1 && (
              <div className="space-y-3 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                <RadioGroup value={split} onValueChange={(x) => setSplit(x as typeof split)} className="flex gap-5">
                  <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="equal" />{t("splitEqual")}</label>
                  <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="manual" />{t("splitManual")}</label>
                </RadioGroup>
                <ul className="space-y-1.5 text-sm">
                  {v.agentIds.map((id, i) => (
                    <li key={id} className="flex items-center justify-between gap-3">
                      <span>{agents.find((a) => a.id === id)?.name}</span>
                      {split === "equal" ? (
                        <span className="font-medium">{equal[i]}</span>
                      ) : (
                        <Input type="number" min={1} className="h-8 w-24" aria-label={t("targetFor", { name: agents.find((a) => a.id === id)?.name ?? "" })} value={manual[id] ?? equal[i]} onChange={(e) => setManual({ ...manual, [id]: Number(e.target.value) || 0 })} />
                      )}
                    </li>
                  ))}
                </ul>
                <FieldError errors={err("targets")} />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="fa-start">{t("startDate")}</FieldLabel>
                <Input id="fa-start" type="date" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} />
              </Field>
              <Field data-invalid={Boolean(errors.endDate)}>
                <FieldLabel htmlFor="fa-end">{t("endDate")}</FieldLabel>
                <Input id="fa-end" type="date" value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} />
                <FieldError errors={err("endDate")} />
              </Field>
            </div>
            {outsideSchedule && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{t("outsideSchedule")}</p>}
            <Field>
              <FieldLabel>{t("gps")}</FieldLabel>
              <RadioGroup value={v.gpsMode} onValueChange={(x) => set({ gpsMode: x as AssignmentFormValues["gpsMode"] })} className="flex flex-wrap gap-5">
                {(["REQUIRED", "OPTIONAL", "OFF"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm"><RadioGroupItem value={m} />{t(`gpsModes.${m}`)}</label>
                ))}
              </RadioGroup>
            </Field>
            <Field>
              <FieldLabel htmlFor="fa-instructions">{t("instructions")}</FieldLabel>
              <Textarea id="fa-instructions" rows={3} maxLength={2000} value={v.instructions} placeholder={t("instructionsPlaceholder")} onChange={(e) => set({ instructions: e.target.value })} />
            </Field>
          </div>
        </ComponentCard>
        <ComponentCard title={t("area")} desc={t("areaHint")}>
          <div className="space-y-4">
            <Field data-invalid={Boolean(errors.areaName)}>
              <FieldLabel htmlFor="fa-area">{t("areaName")}</FieldLabel>
              <Input id="fa-area" maxLength={150} value={v.areaName} placeholder={t("areaNamePlaceholder")} onChange={(e) => set({ areaName: e.target.value })} />
              <FieldError errors={err("areaName")} />
            </Field>
            <FieldMap editArea={{ lat: v.areaLat, lng: v.areaLng, radiusM: v.areaRadiusM }} onAreaChange={(c) => set({ areaLat: c.lat, areaLng: c.lng })} height="22rem" center={v.areaLat != null && v.areaLng != null ? [v.areaLat, v.areaLng] : undefined} />
            <div className="flex flex-wrap items-end gap-3">
              <Field className="w-40">
                <FieldLabel htmlFor="fa-radius">{t("radius")}</FieldLabel>
                <Input id="fa-radius" type="number" min={100} max={20000} step={100} value={v.areaRadiusM} onChange={(e) => set({ areaRadiusM: Number(e.target.value) || 0 })} />
              </Field>
              <p className="pb-2 text-sm text-gray-500 dark:text-gray-400">{v.areaLat != null ? `${v.areaLat}, ${v.areaLng}` : t("noArea")}</p>
              {v.areaLat != null && (
                <Button variant="ghost" size="sm" onClick={() => set({ areaLat: null, areaLng: null })}>
                  {t("clearArea")}
                </Button>
              )}
            </div>
            <FieldError errors={err("areaRadiusM")} />
          </div>
        </ComponentCard>
      </div>
      <div className="sticky bottom-4 z-30 mt-6 flex justify-end gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-3 shadow-theme-lg dark:border-gray-800 dark:bg-gray-900">
        <Button variant="outline" onClick={() => router.back()}>
          {tc("cancel")}
        </Button>
        <Button onClick={save} disabled={saving}>
          {editing ? tc("save") : t("create")}
        </Button>
      </div>
    </>
  );
}
