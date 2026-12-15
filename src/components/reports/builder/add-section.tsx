"use client";

import OptionSelect from "@/components/common/option-select";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { CROSSTAB_COLUMN_TYPES, CROSSTAB_ROW_TYPES, TEXT_RESULT_TYPES } from "@/lib/analytics-types";
import { CROSSTAB_FIELDS, COMPARE_BY } from "@/lib/validation/analytics";
import { SHARE_SOURCES } from "@/lib/validation/share-link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { BuilderSection } from "./sections-list";
import type { BuilderSurvey } from "./types";

const ROW_TYPES = CROSSTAB_ROW_TYPES;
const COL_TYPES = CROSSTAB_COLUMN_TYPES;

interface AddSectionProps {
  open: boolean;
  survey: BuilderSurvey;
  language: string;
  onClose: () => void;
  onAdd: (s: BuilderSection) => void;
}

/** Adds a cross-tab, a comparison or a text answers sample. */
export default function AddSection({ open, survey, language, onClose, onAdd }: AddSectionProps) {
  const t = useTranslations("reports.builder");
  const tf = useTranslations("analytics.fields");
  const tc = useTranslations("results.compare");
  const tr = useTranslations("responses");
  const ts = useTranslations("share.sources");
  const [type, setType] = useState<"crosstab" | "comparison" | "texts">("crosstab");
  const [row, setRow] = useState("");
  const [col, setCol] = useState("field:region");
  const [by, setBy] = useState<(typeof COMPARE_BY)[number]>("region");
  const [a, setA] = useState({ value: "", dateFrom: "", dateTo: "" });
  const [b, setB] = useState({ value: "", dateFrom: "", dateTo: "" });
  const [textKey, setTextKey] = useState("");
  const label = (k: string) => {
    const q = survey.questions.find((x) => x.key === k);
    return q ? q.texts[language] || q.texts[survey.defaultLanguage] || k : k;
  };
  const rowQs = survey.questions.filter((q) => ROW_TYPES.includes(q.type) && !q.removed);
  const options: Record<string, { value: string; label: string }[]> = {
    region: survey.regions.map((r) => ({ value: r.id, label: r.name })),
    customerType: ["prepaid", "postpaid"].map((c) => ({ value: c, label: tr(`customerTypes.${c}`) })),
    source: SHARE_SOURCES.map((s) => ({ value: s, label: ts(s) })),
    version: survey.versions.map((v) => ({ value: v.id, label: tc("version", { n: v.versionNo }) })),
  };
  const id = () => Math.random().toString(36).slice(2, 10);

  const add = () => {
    if (type === "crosstab" && row) {
      const colLabel = col.startsWith("q:") ? label(col.slice(2)) : tf(col.replace("field:", ""));
      onAdd({ id: id(), type, questionKey: row, column: col, enabled: true, removable: true, label: t("crosstabLabel", { row: label(row), column: colLabel }) });
    } else if (type === "comparison") {
      onAdd({ id: id(), type, compare: { by, a, b }, enabled: true, removable: true, label: t("comparisonLabel", { by: tc(`byOptions.${by}`) }) });
    } else if (type === "texts") {
      onAdd({ id: id(), type, questionKey: textKey || undefined, enabled: true, removable: true, label: textKey ? t("textsOf", { question: label(textKey) }) : t("textsAll") });
    }
    onClose();
  };

  const side = (v: typeof a, set: (x: typeof a) => void, name: string) =>
    by === "period" ? (
      <div className="flex items-center gap-2">
        <Input type="date" aria-label={`${name} ${tc("from")}`} value={v.dateFrom} onChange={(e) => set({ ...v, dateFrom: e.target.value })} />
        <Input type="date" aria-label={`${name} ${tc("to")}`} value={v.dateTo} onChange={(e) => set({ ...v, dateTo: e.target.value })} />
      </div>
    ) : (
      <OptionSelect value={v.value} onChange={(x) => set({ ...v, value: x })} options={options[by]} ariaLabel={name} />
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addSection")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <OptionSelect value={type} onChange={(v) => setType(v as typeof type)} options={(["crosstab", "comparison", "texts"] as const).map((k) => ({ value: k, label: t(`sectionTypes.${k}`) }))} ariaLabel={t("sectionType")} />
          {type === "crosstab" && (
            <>
              <Field>
                <FieldLabel>{t("rows")}</FieldLabel>
                <OptionSelect value={row} onChange={setRow} options={rowQs.map((q) => ({ value: q.key, label: label(q.key) }))} ariaLabel={t("rows")} />
              </Field>
              <Field>
                <FieldLabel>{t("columns")}</FieldLabel>
                <OptionSelect
                  value={col}
                  onChange={setCol}
                  options={[...CROSSTAB_FIELDS.map((f) => ({ value: `field:${f}`, label: tf(f) })), ...survey.questions.filter((q) => COL_TYPES.includes(q.type) && q.key !== row && !q.removed).map((q) => ({ value: `q:${q.key}`, label: label(q.key) }))]}
                  ariaLabel={t("columns")}
                />
              </Field>
            </>
          )}
          {type === "comparison" && (
            <>
              <OptionSelect value={by} onChange={(v) => setBy(v as typeof by)} options={COMPARE_BY.map((x) => ({ value: x, label: tc(`byOptions.${x}`) }))} ariaLabel={tc("by")} />
              <Field>
                <FieldLabel>{tc("groupA")}</FieldLabel>
                {side(a, setA, tc("groupA"))}
              </Field>
              <Field>
                <FieldLabel>{tc("groupB")}</FieldLabel>
                {side(b, setB, tc("groupB"))}
              </Field>
            </>
          )}
          {type === "texts" && (
            <OptionSelect value={textKey} onChange={setTextKey} allLabel={t("allTextQuestions")} options={survey.questions.filter((q) => TEXT_RESULT_TYPES.includes(q.type)).map((q) => ({ value: q.key, label: label(q.key) }))} ariaLabel={t("sectionTypes.texts")} />
          )}
        </div>
        <DialogFooter className="mx-0 mb-0 p-0">
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={add} disabled={type === "crosstab" && !row}>
            {t("add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
