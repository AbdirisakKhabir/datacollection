import { splitGridCell, type QuestionDef } from "@/shared/survey-engine";

/**
 * Builds the export columns for one survey (spec §10.4). Pure, so it can be
 * unit-tested; the export service streams rows through it.
 */
export type LabelMode = "values" | string; // a language code, or option values

export interface ExportAnswer {
  status: "ANSWERED" | "SKIPPED" | "NOT_SHOWN";
  valueText: string | null;
  valueNumber: number | null;
  valueOptions: string[] | null;
}

export interface ExportColumn {
  key: string;
  header: string;
  /** Cell value for one response's answers. */
  value: (answers: Map<string, ExportAnswer>) => string | number | null;
}

export const SKIPPED = "(skipped)";

/** Yes/No labels in the export language (custom labels or the standard words). */
export type YesNoLabels = (q: QuestionDef) => { yes: string; no: string };

function optionText(q: QuestionDef, key: string, mode: LabelMode, defaultLanguage: string, yesNo?: YesNoLabels) {
  if (q.type === "YES_NO") return mode === "values" || !yesNo || (key !== "yes" && key !== "no") ? key : yesNo(q)[key];
  const list = q.options;
  const o = list.find((x) => x.key === key);
  if (!o) return key;
  if (mode === "values") return o.value;
  return o.labels[mode] || o.labels[defaultLanguage] || o.value;
}

export function questionColumns(questions: QuestionDef[], mode: LabelMode, defaultLanguage: string, yesNo?: YesNoLabels): ExportColumn[] {
  const cols: ExportColumn[] = [];
  for (const q of questions) {
    const base = (answers: Map<string, ExportAnswer>) => {
      const a = answers.get(q.key);
      if (!a || a.status === "NOT_SHOWN") return null;
      if (a.status === "SKIPPED") return SKIPPED;
      return a;
    };
    if (q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID") {
      // One column per row: the chosen column(s) of that row.
      for (const r of q.rows ?? []) {
        cols.push({
          key: `${q.key}__${r.key}`,
          header: `${q.key}__${r.key}`,
          value: (answers) => {
            const a = base(answers);
            if (a === null || typeof a === "string") return a;
            const picked = (a.valueOptions ?? []).map(splitGridCell).filter((c) => c.row === r.key);
            return picked.length ? picked.map((c) => optionText(q, c.column, mode, defaultLanguage, yesNo)).join("; ") : null;
          },
        });
      }
      continue;
    }
    if (q.type === "FILE_UPLOAD") {
      // Files are downloaded from the response; the export shows how many were sent.
      cols.push({
        key: q.key,
        header: q.key,
        value: (answers) => {
          const a = base(answers);
          if (a === null || typeof a === "string") return a;
          return a.valueOptions?.length ?? 0;
        },
      });
      continue;
    }
    cols.push({
      key: q.key,
      header: q.key,
      value: (answers) => {
        const a = base(answers);
        if (a === null || typeof a === "string") return a;
        if (a.valueOptions?.length) return a.valueOptions.map((k) => optionText(q, k, mode, defaultLanguage, yesNo)).join("; ");
        if (a.valueNumber !== null) return a.valueNumber;
        return a.valueText;
      },
    });
    if (q.type === "MULTIPLE_CHOICE") {
      for (const o of q.options) {
        cols.push({
          key: `${q.key}__${o.key}`,
          header: `${q.key}__${o.key}`,
          value: (answers) => {
            const a = base(answers);
            if (a === null || typeof a === "string") return a === SKIPPED ? null : a;
            return a.valueOptions?.includes(o.key) ? 1 : 0;
          },
        });
      }
    }
    if (q.options.some((o) => o.isOther)) {
      cols.push({
        key: `${q.key}__other`,
        header: `${q.key}__other`,
        value: (answers) => {
          const a = base(answers);
          return a && typeof a !== "string" && a.valueOptions?.length ? (a.valueText ?? null) : null;
        },
      });
    }
  }
  return cols;
}

/** Titles for the Excel layout: the question as written, and a grid row's label. */
export interface AnswerTitles {
  question: (q: QuestionDef) => string;
  row: (q: QuestionDef, row: QuestionDef["options"][number]) => string;
}

/**
 * The Excel layout: one column per question titled with the question
 * itself, holding only what the respondent answered (skipped and not shown
 * are empty). Checkboxes stay in one cell; an "Other" choice shows the typed
 * text; grids get one column per row.
 */
export function answerColumns(questions: QuestionDef[], mode: LabelMode, defaultLanguage: string, titles: AnswerTitles, yesNo?: YesNoLabels): ExportColumn[] {
  const cols: ExportColumn[] = [];
  const answered = (answers: Map<string, ExportAnswer>, q: QuestionDef) => {
    const a = answers.get(q.key);
    return a && a.status === "ANSWERED" ? a : null;
  };
  for (const q of questions) {
    const title = titles.question(q);
    if (q.type === "CHOICE_GRID" || q.type === "CHECKBOX_GRID") {
      for (const r of q.rows ?? []) {
        cols.push({
          key: `${q.key}__${r.key}`,
          header: `${title} – ${titles.row(q, r)}`,
          value: (answers) => {
            const a = answered(answers, q);
            const picked = (a?.valueOptions ?? []).map(splitGridCell).filter((c) => c.row === r.key);
            return picked.length ? picked.map((c) => optionText(q, c.column, mode, defaultLanguage, yesNo)).join("; ") : null;
          },
        });
      }
      continue;
    }
    cols.push({
      key: q.key,
      header: title,
      value: (answers) => {
        const a = answered(answers, q);
        if (!a) return null;
        if (q.type === "FILE_UPLOAD") return a.valueOptions?.length ?? 0;
        if (a.valueOptions?.length) {
          return a.valueOptions
            .map((k) => {
              const other = q.options.find((o) => o.key === k)?.isOther;
              const text = optionText(q, k, mode, defaultLanguage, yesNo);
              return other && a.valueText ? `${text}: ${a.valueText}` : text;
            })
            .join("; ");
        }
        if (a.valueNumber !== null) return a.valueNumber;
        return a.valueText;
      },
    });
  }
  return cols;
}
