"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ApiError, api } from "@/lib/api-client";
import { useFieldError } from "@/lib/use-field-error";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { ScheduleRow, UserOption } from "./types";

interface ScheduleDialogProps {
  /** null = closed; { reportId } = new; a row = edit. */
  target: { reportId: string } | ScheduleRow | null;
  users: UserOption[];
  canEmailExternal: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Daily / weekly / monthly report by email (spec §9.4). Times are Somaliland time. */
export default function ScheduleDialog({ target, users, canEmailExternal, onClose, onSaved }: ScheduleDialogProps) {
  const t = useTranslations("reports.scheduleDialog");
  const tc = useTranslations("common");
  const toast = useToast();
  const fieldError = useFieldError();
  const editing = target && "id" in target ? target : null;
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY" | "MONTHLY">("WEEKLY");
  const [dayOfWeek, setDayOfWeek] = useState("1");
  const [dayOfMonth, setDayOfMonth] = useState("1");
  const [time, setTime] = useState("08:00");
  const [formats, setFormats] = useState<("PDF" | "XLSX")[]>(["PDF"]);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [external, setExternal] = useState("");
  const [stop, setStop] = useState<"closed" | "date" | "never">("closed");
  const [endsAt, setEndsAt] = useState("");
  const [active, setActive] = useState(true);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const e = "id" in target ? target : null;
    setFrequency(e?.frequency ?? "WEEKLY");
    setDayOfWeek(String(e?.dayOfWeek ?? 1));
    setDayOfMonth(String(e?.dayOfMonth ?? 1));
    setTime(e?.timeOfDay ?? "08:00");
    setFormats(e?.formats ?? ["PDF"]);
    setRecipients(e?.recipientUserIds ?? []);
    setExternal((e?.externalEmails ?? []).join(", "));
    setStop(e ? (e.endsAt ? "date" : e.stopWhenClosed ? "closed" : "never") : "closed");
    setEndsAt(e?.endsAt ? new Date(Date.parse(e.endsAt) + 3 * 3_600_000).toISOString().slice(0, 10) : "");
    setActive(e?.isActive ?? true);
    setErrors({});
  }, [target]);

  const save = async () => {
    if (!target) return;
    setSaving(true);
    setErrors({});
    const body = {
      reportId: "id" in target ? target.reportId : target.reportId,
      frequency,
      dayOfWeek: Number(dayOfWeek),
      dayOfMonth: Number(dayOfMonth),
      timeOfDay: time,
      formats,
      recipientUserIds: recipients,
      externalEmails: external.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean),
      stopWhenClosed: stop === "closed",
      endsAt: stop === "date" && endsAt ? new Date(`${endsAt}T23:59:00+03:00`).toISOString() : null,
      isActive: active,
    };
    try {
      if (editing) await api(`/api/report-schedules/${editing.id}`, { method: "PATCH", body });
      else await api("/api/report-schedules", { method: "POST", body });
      toast.success(t(editing ? "saved" : "created"));
      onSaved();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e instanceof Error ? e.message : tc("genericError"));
    } finally {
      setSaving(false);
    }
  };

  const err = (k: string) => fieldError(errors[k] ? { message: errors[k][0] } : undefined);
  const shown = users.filter((u) => !search || `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(editing ? "editTitle" : "title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="sch-frequency">{t("frequency")}</FieldLabel>
              <OptionSelect id="sch-frequency" value={frequency} onChange={(v) => setFrequency(v as typeof frequency)} options={["DAILY", "WEEKLY", "MONTHLY"].map((f) => ({ value: f, label: t(`frequencies.${f}`) }))} />
            </Field>
            {frequency === "WEEKLY" && (
              <Field>
                <FieldLabel htmlFor="sch-dow">{t("day")}</FieldLabel>
                <OptionSelect id="sch-dow" value={dayOfWeek} onChange={setDayOfWeek} options={DAYS.map((d) => ({ value: String(d), label: t(`days.${d}`) }))} />
              </Field>
            )}
            {frequency === "MONTHLY" && (
              <Field>
                <FieldLabel htmlFor="sch-dom">{t("dayOfMonth")}</FieldLabel>
                <OptionSelect id="sch-dom" value={dayOfMonth} onChange={setDayOfMonth} options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
              </Field>
            )}
            <Field>
              <FieldLabel htmlFor="sch-time">{t("time")}</FieldLabel>
              <Input id="sch-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              <FieldDescription>{t("timeHint")}</FieldDescription>
              <FieldError errors={err("timeOfDay")} />
            </Field>
          </div>

          <Field>
            <FieldLabel>{t("formats")}</FieldLabel>
            <div className="flex gap-5">
              {(["PDF", "XLSX"] as const).map((f) => (
                <label key={f} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <Checkbox id={`sch-format-${f}`} aria-label={f === "PDF" ? "PDF" : "Excel"} checked={formats.includes(f)} onCheckedChange={(on) => setFormats(on ? [...formats, f] : formats.filter((x) => x !== f))} />
                  {f === "PDF" ? "PDF" : "Excel"}
                </label>
              ))}
            </div>
            <FieldError errors={err("formats")} />
          </Field>

          <Field>
            <FieldLabel htmlFor="sch-search">{t("recipients")}</FieldLabel>
            <Input id="sch-search" placeholder={t("searchUsers")} value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2 custom-scrollbar dark:border-gray-800">
              {shown.map((u) => (
                <label key={u.id} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-white/5">
                  <Checkbox id={`sch-user-${u.id}`} aria-label={u.name} checked={recipients.includes(u.id)} onCheckedChange={(on) => setRecipients(on ? [...recipients, u.id] : recipients.filter((x) => x !== u.id))} />
                  <span>{u.name}</span>
                  <span className="truncate text-xs text-gray-500">{u.email}</span>
                </label>
              ))}
            </div>
            <FieldDescription>{t("selected", { count: recipients.length })}</FieldDescription>
            <FieldError errors={err("recipientUserIds")} />
          </Field>

          {canEmailExternal && (
            <Field>
              <FieldLabel htmlFor="sch-external">{t("external")}</FieldLabel>
              <Textarea id="sch-external" rows={2} value={external} onChange={(e) => setExternal(e.target.value)} placeholder="name@telesom.net" />
              <FieldDescription>{t("externalHint")}</FieldDescription>
              <FieldError errors={err("externalEmails")} />
            </Field>
          )}

          <Field>
            <FieldLabel>{t("stop")}</FieldLabel>
            <RadioGroup value={stop} onValueChange={(v) => setStop(v as typeof stop)} className="space-y-2">
              {(["closed", "date", "never"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <RadioGroupItem value={k} />
                  {t(`stops.${k}`)}
                </label>
              ))}
            </RadioGroup>
            {stop === "date" && <Input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-48" aria-label={t("stops.date")} />}
          </Field>

          <label className="flex items-center justify-between gap-3 text-sm text-gray-700 dark:text-gray-300">
            {t("active")}
            <Switch checked={active} onCheckedChange={setActive} />
          </label>
        </div>
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button variant="outline" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button onClick={save} disabled={saving}>
            {tc("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
